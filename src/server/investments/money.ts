import "server-only";
import { currencyExponent, type CurrencyCode } from "@/lib/currency";

// The project's target is below ES2020, so there are no `10n` literals.
const [ZERO, TWO, TEN] = [BigInt(0), BigInt(2), BigInt(10)];

/** `10^exponent`, exactly. */
export function powerOfTen(exponent: number): bigint {
	return TEN ** BigInt(exponent);
}

/** `numerator ÷ denominator` rounded half away from zero (MON-7), in whole numbers alone: 5 ÷ 2
 * is 3 and −5 ÷ 2 is −3. The denominator is above zero. */
export function roundedDivision(numerator: bigint, denominator: bigint): bigint {
	if (denominator <= ZERO)
		throw new RangeError("A division needs a number above zero.");
	const magnitude = numerator < ZERO ? -numerator : numerator;
	const rounded = (magnitude * TWO + denominator) / (denominator * TWO);
	return numerator < ZERO ? -rounded : rounded;
}

/** `numerator ÷ denominator` cut down to a whole number: 5 ÷ 2 is 2. Quantities use it, so nobody
 * gets more units than their money buys (BR-F07-05). The numerator is zero or more and the
 * denominator above zero. */
export function cutDivision(numerator: bigint, denominator: bigint): bigint {
	return numerator / denominator;
}

/** What one US dollar is worth in each currency, as `[num, den]`: a fixed mock factor, not an
 * exchange rate (F07 section 3, D-274). */
export const CURRENCY_FACTORS = {
	USD: [1, 1],
	INR: [83, 1],
	EUR: [9, 10],
	GBP: [4, 5],
	JPY: [150, 1],
	KWD: [3, 10],
} as const satisfies Record<CurrencyCode, readonly [num: number, den: number]>;

/** The decimal places of a base price, which is in 10⁻⁸ USD. */
const PRICE_PLACES = 8;

/**
 * The money value of some units at a base price, in minor units of `currency` (F07 section 3,
 * MON-9). `units` counts the smallest part of the asset, 10^−`scale` of a whole one. It is one
 * step, rounded once: a unit price rounded first would misvalue a cheap coin by up to 17%.
 */
export function moneyFromUnits(
	units: bigint,
	scale: number,
	basePrice: bigint,
	currency: CurrencyCode,
): bigint {
	const [num, den] = CURRENCY_FACTORS[currency];
	return roundedDivision(
		units * basePrice * BigInt(num) * powerOfTen(currencyExponent(currency)),
		BigInt(den) * powerOfTen(PRICE_PLACES + scale),
	);
}
