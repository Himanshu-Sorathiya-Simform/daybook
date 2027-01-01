import "server-only";
import { cutDivision, powerOfTen } from "./money";

/** Quantities are whole counts of an asset's smallest part, 10^−scale of a unit, so sums and
 * products stay exact. The table and the answers write them as decimals (MON-9), which never go
 * through a number: a crypto quantity could outgrow one. */

/** Decimals without their closing zeros: "500" is "5", and "000" is "". */
function withoutClosingZeros(decimals: string): string {
	let end = decimals.length;
	while (decimals[end - 1] === "0") end--;
	return decimals.slice(0, end);
}

/** A count as a decimal without closing zeros: 7,500 at scale 3 is "7.5". */
export function unitsText(units: bigint, scale: number): string {
	const one = powerOfTen(scale);
	const part = withoutClosingZeros(String(units % one).padStart(scale, "0"));
	const whole = String(cutDivision(units, one));
	return part ? `${whole}.${part}` : whole;
}

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** The count of a stored decimal: "7.5" at scale 3 is 7,500. It fails on a quantity finer than
 * the asset's scale, which the generator never writes: dropping the rest would lose money. */
export function unitsFrom(text: string, scale: number): bigint {
	const [, whole, part = ""] = DECIMAL.exec(text) ?? [];
	const kept = withoutClosingZeros(part);
	if (whole === undefined || kept.length > scale)
		throw new RangeError(`"${text}" is no quantity with ${scale} decimals.`);
	return BigInt(whole + kept.padEnd(scale, "0"));
}
