// @vitest-environment node
import { describe, expect, test } from "vitest";

import { unitsFrom, unitsText } from "../units";

const BOTH: [units: string, scale: number, text: string][] = [
	["1", 0, "1"],
	["20", 0, "20"],
	["12345", 3, "12.345"],
	["7500", 3, "7.5"],
	["999", 3, "0.999"],
	["1000", 3, "1"],
	["10000", 3, "10"],
	["1", 3, "0.001"],
	["1010", 3, "1.01"],
	["1", 8, "0.00000001"],
	["156002946", 8, "1.56002946"],
	["500000000000", 8, "5000"],
	["0", 3, "0"],
	// Past what a number holds exactly.
	["10000000012345678901", 8, "100000000123.45678901"],
];

test.each(BOTH)("%s parts of 10^-%i are written %s", (units, scale, text) => {
	expect(unitsText(BigInt(units), scale)).toBe(text);
});

describe("a stored quantity", () => {
	test.each(BOTH)("%s parts of 10^-%i are read from %s", (units, scale, text) => {
		expect(unitsFrom(text, scale)).toBe(BigInt(units));
	});

	test("may have closing zeros, past the scale too", () => {
		expect(unitsFrom("7.500", 3)).toBe(BigInt(7_500));
		expect(unitsFrom("10.0000", 3)).toBe(BigInt(10_000));
		expect(unitsFrom("10.0", 0)).toBe(BigInt(10));
		expect(unitsFrom("1.0100", 3)).toBe(BigInt(1_010));
		expect(unitsFrom("0.000", 3)).toBe(BigInt(0));
	});

	test.each([
		["1.2345", 3],
		["1.5", 0],
		["0.000000001", 8],
	])("%s is refused at %i decimals", (text, scale) => {
		expect(() => unitsFrom(text, scale)).toThrow(
			new RangeError(`"${text}" is no quantity with ${scale} decimals.`),
		);
	});

	test.each(["", "-1", "1e3", "1.", ".5", "1,000", " 1", "1\n2", "NaN"])(
		"%j is refused",
		(text) => {
			expect(() => unitsFrom(text, 8)).toThrow(RangeError);
		},
	);
});
