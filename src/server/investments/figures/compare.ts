import "server-only";
import { currencyExponent } from "@/lib/currency";
import type { CompareAsset } from "@/lib/investments/answers";
import { CURRENCY_FACTORS, cutDivision, moneyFromUnits, powerOfTen } from "../money";
import { type PortfolioData, priceAt, type Trade, ZERO } from "./portfolio";

/** Compared units are kept to 8 decimals, whatever the asset's own scale (MON-9). */
const COMPARE_SCALE = 8;

/**
 * Follows the same money, on the same days, in one asset (BR-F07-24): `trade` takes the next
 * trade, by date, and `valueAt` says what the units are worth at the close of a day. Units bought
 * are cut and never rounded up, and a sell never takes more than are left.
 */
export function comparison(
	{ prices, currency }: PortfolioData,
	compare: CompareAsset,
) {
	const [num, den] = CURRENCY_FACTORS[currency];
	const minorPerUnit = BigInt(num) * powerOfTen(currencyExponent(currency));
	let units = ZERO;
	return {
		trade({ date, side, flow }: Pick<Trade, "date" | "side" | "flow">) {
			const price = priceAt(prices, compare, date);
			if (!price) return;
			const moved = cutDivision(
				flow * BigInt(den) * powerOfTen(2 * COMPARE_SCALE),
				price.basePrice * minorPerUnit,
			);
			if (side === "buy") units += moved;
			else units = moved < units ? units - moved : ZERO;
		},
		valueAt(date: string): bigint {
			const price = priceAt(prices, compare, date);
			return price ?
					moneyFromUnits(units, COMPARE_SCALE, price.basePrice, currency)
				:	ZERO;
		},
	};
}
