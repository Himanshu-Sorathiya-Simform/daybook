import "server-only";
import { compareCodeUnits } from "@/lib/compare";
import type { Holding, HoldingRow } from "@/lib/investments/answers";
import type { DateRange } from "@/lib/investments/ranges";
import { daysAfter, shiftDays } from "@/lib/time";
import { powerOfTen, roundedDivision } from "../money";
import { unitsText } from "../units";
import {
	type PortfolioData,
	priceAt,
	scaleOf,
	tenthsOf,
	toNumber,
	valueAt,
	worth,
	ZERO,
} from "./portfolio";

/** What one asset came to by a date: the units left, what they cost, and what selling gained. */
export type Position = {
	assetKey: string;
	units: bigint;
	cost: bigint;
	realized: bigint;
	value: bigint;
};

/** Every asset traded by the close of `date`, sold-out ones too, by average cost (BR-F07-10,
 * BR-F07-21): a buy adds its money to the cost, and a sell takes the cost of the units sold. */
export function positionsAt(data: PortfolioData, date: string): Position[] {
	const positions = new Map<string, Position>();
	for (const trade of data.trades) {
		if (trade.date > date) break;
		const { assetKey } = trade;
		let position = positions.get(assetKey);
		if (!position)
			positions.set(
				assetKey,
				(position = {
					assetKey,
					units: ZERO,
					cost: ZERO,
					realized: ZERO,
					value: ZERO,
				}),
			);
		if (trade.side === "buy") position.cost += trade.flow;
		else {
			const removed = roundedDivision(
				position.cost * trade.units,
				position.units,
			);
			position.cost -= removed;
			position.realized += trade.flow - removed;
		}
		position.units += trade.signedUnits;
	}
	for (const position of positions.values())
		position.value = worth(data, position.assetKey, position.units, date);
	return [...positions.values()];
}

/** The figures of one held asset at the close of `date`, of a portfolio worth `total`. */
function holdingOf(
	data: PortfolioData,
	{ assetKey, units, cost, realized, value }: Position,
	date: string,
	total: bigint,
): Holding {
	const { symbol, name, type } = data.assets.get(assetKey)!;
	const one = powerOfTen(scaleOf(type));
	return {
		assetKey,
		symbol,
		name,
		type,
		quantity: unitsText(units, scaleOf(type)),
		priceMinor: toNumber(worth(data, assetKey, one, date)),
		avgCostMinor: toNumber(roundedDivision(cost * one, units)),
		costMinor: toNumber(cost),
		valueMinor: toNumber(value),
		gainMinor: toNumber(value - cost),
		gainTenths: tenthsOf(value - cost, cost),
		realizedMinor: toNumber(realized),
		// A portfolio worth nothing has no shares to give.
		shareTenths: tenthsOf(value, total) ?? 0,
	};
}

/** What is held at the close of `date`, from the largest value to the smallest, ties by key
 * (BR-F07-13). */
export function holdingsAt(data: PortfolioData, date: string): Holding[] {
	const total = valueAt(data, date);
	return positionsAt(data, date)
		.filter((position) => position.units > ZERO)
		.map((position) => holdingOf(data, position, date, total))
		.sort(
			(a, b) =>
				b.valueMinor - a.valueMinor
				|| compareCodeUnits(a.assetKey, b.assetKey),
		);
}

/** The most steps a price line takes over a range. */
const LINE_STEPS = 40;

/** An asset's base price on up to 41 days spread over a range, oldest first (BR-F07-28). */
export function priceLine(
	{ prices }: PortfolioData,
	assetKey: string,
	{ from, to }: DateRange,
): number[] {
	const days = daysAfter(from)(to);
	const steps = Math.min(days, LINE_STEPS);
	const dates =
		steps === 0 ?
			[from]
		:	Array.from({ length: steps + 1 }, (_, index) =>
				shiftDays(
					from,
					Number(roundedDivision(BigInt(index * days), BigInt(steps))),
				),
			);
	return dates.flatMap((date) => {
		const price = priceAt(prices, assetKey, date);
		return price ? [toNumber(price.basePrice)] : [];
	});
}

/** The holdings at the end of a range, each with its price line over it. */
export function holdingRows(data: PortfolioData, range: DateRange): HoldingRow[] {
	return holdingsAt(data, range.to).map((holding) => ({
		...holding,
		priceLine: priceLine(data, holding.assetKey, range),
	}));
}
