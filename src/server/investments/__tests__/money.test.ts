// @vitest-environment node
import { describe, expect, test } from "vitest";

import { CURRENCY_EXPONENTS, type CurrencyCode } from "@/lib/currency";
import {
	CURRENCY_FACTORS,
	cutDivision,
	moneyFromUnits,
	powerOfTen,
	roundedDivision,
} from "../money";

const big = (value: number | string) => BigInt(value);

test("a power of ten is exact, past what a number holds", () => {
	expect(powerOfTen(0)).toBe(big(1));
	expect(powerOfTen(8)).toBe(big(100_000_000));
	expect(powerOfTen(24)).toBe(big("1000000000000000000000000"));
});

describe("a rounded division (MON-7)", () => {
	test.each([
		[5, 2, 3],
		[-5, 2, -3],
		[4, 3, 1],
		[-4, 3, -1],
		[5, 3, 2],
		[1, 2, 1],
		[-1, 2, -1],
		[1, 3, 0],
		[-1, 3, 0],
		[0, 7, 0],
		[6, 3, 2],
		[-6, 3, -2],
		[49, 100, 0],
		[50, 100, 1],
		[7, 1, 7],
	])("%i ÷ %i is %i", (numerator, denominator, expected) => {
		expect(roundedDivision(big(numerator), big(denominator))).toBe(
			big(expected),
		);
	});

	test("keeps every digit of large numbers", () => {
		expect(roundedDivision(big("30000000000000000000000001"), big(2))).toBe(
			big("15000000000000000000000001"),
		);
	});

	test.each([0, -1])("refuses to divide by %i", (denominator) => {
		expect(() => roundedDivision(big(1), big(denominator))).toThrow(
			new RangeError("A division needs a number above zero."),
		);
	});
});

test.each([
	[5, 2, 2],
	[4, 2, 2],
	[1, 2, 0],
	[0, 3, 0],
	[999, 1_000, 0],
])("a cut division: %i ÷ %i is %i", (numerator, denominator, expected) => {
	expect(cutDivision(big(numerator), big(denominator))).toBe(big(expected));
});

describe("the currency factors (F07 section 3, D-274)", () => {
	test("are the spec's, one for each currency", () => {
		expect(CURRENCY_FACTORS).toEqual({
			USD: [1, 1],
			INR: [83, 1],
			EUR: [9, 10],
			GBP: [4, 5],
			JPY: [150, 1],
			KWD: [3, 10],
		});
		expect(Object.keys(CURRENCY_FACTORS).sort()).toEqual(
			Object.keys(CURRENCY_EXPONENTS).sort(),
		);
	});
});

describe("money from units (F07 section 5)", () => {
	const money = (
		units: number | string,
		scale: number,
		basePrice: number | string,
		currency: CurrencyCode,
	) => moneyFromUnits(big(units), scale, big(basePrice), currency);

	test("one stock at 184.184 USD is ₹15,287.27", () => {
		expect(money(1, 0, "18418400000", "INR")).toBe(big(1_528_727));
	});

	test("7.5 units of a fund at 24.00 USD: ₹14,940.00, or €162.00", () => {
		expect(money(7_500, 3, "2400000000", "INR")).toBe(big(1_494_000));
		expect(money(7_500, 3, "2400000000", "EUR")).toBe(big(16_200));
	});

	// AC-F07-11: valued whole, never as 5,000 × the rounded £0.02.
	test("5,000 Zephyr at 0.03 USD are £120.00, though one shows as £0.02", () => {
		expect(money("500000000000", 8, 3_000_000, "GBP")).toBe(big(12_000));
		expect(money("100000000", 8, 3_000_000, "GBP")).toBe(big(2));
	});

	// docs/03-golden-dataset.md, Investments
	test.each([
		["120481928", 10_000],
		["132530120", 11_000],
		["119277108", 9_900],
	])("the golden base price %s is exactly %i paise", (basePrice, paise) => {
		expect(money(1, 0, basePrice, "INR")).toBe(big(paise));
		expect(money(10, 0, basePrice, "INR")).toBe(big(paise * 10));
	});

	test.each([
		["USD", 10_000],
		["INR", 830_000],
		["EUR", 9_000],
		["GBP", 8_000],
		["JPY", 15_000],
		["KWD", 30_000],
	] as const)(
		"100.00 USD is worth %s %i in its smallest unit",
		(currency, minor) => {
			expect(money(1, 0, "10000000000", currency)).toBe(big(minor));
		},
	);

	test("rounds half away from zero, once", () => {
		// 0.005 USD and a hair less.
		expect(money(1, 0, 500_000, "USD")).toBe(big(1));
		expect(money(1, 0, 499_999, "USD")).toBe(big(0));
	});

	test("nothing is worth nothing", () => {
		expect(money(0, 3, "2400000000", "INR")).toBe(big(0));
		expect(money(5, 0, 0, "INR")).toBe(big(0));
	});

	test("a hundred million coins at a coin's highest price keep every digit", () => {
		expect(money("10000000012345678", 8, "4200000012345678", "USD")).toBe(
			// 100,000,000.12345678 × 42,000,000.12345678 USD is 4.2 × 10^15, plus
			// 0.12345678 × 142,000,000 = 17,530,862.76, plus 0.12345678² = 0.0152.
			big("420000001753086278"),
		);
	});
});
