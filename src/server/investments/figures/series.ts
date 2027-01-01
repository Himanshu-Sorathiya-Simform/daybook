import "server-only";
import {
	firstDayOf,
	lastDayOf,
	monthOf,
	monthsFrom,
	monthsStarting,
} from "@/lib/budgets/months";
import type {
	CompareAsset,
	PortfolioSeries,
	SeriesMonth,
	SeriesPoint,
} from "@/lib/investments/answers";
import type { DateRange } from "@/lib/investments/ranges";
import { datesIn } from "../prices";
import { comparison } from "./compare";
import {
	changeIn,
	type PortfolioData,
	toNumber,
	tradeItem,
	worthOf,
	ZERO,
} from "./portfolio";

/** The portfolio at the close of each day of a range (BR-F07-14), and with `compare` what the
 * same money would be worth there. One pass over the days and the trades together. */
function pointsIn(
	data: PortfolioData,
	{ from, to }: DateRange,
	compare?: CompareAsset,
): SeriesPoint[] {
	const same = compare && comparison(data, compare);
	const held = new Map<string, bigint>();
	let invested = ZERO;
	let next = 0;
	return datesIn(from, to).map((date) => {
		// The first day also takes every trade before the range.
		for (; next < data.trades.length; next++) {
			const trade = data.trades[next]!;
			if (trade.date > date) break;
			held.set(
				trade.assetKey,
				(held.get(trade.assetKey) ?? ZERO) + trade.signedUnits,
			);
			invested += trade.signedFlow;
			same?.trade(trade);
		}
		return {
			date,
			valueMinor: toNumber(worthOf(data, held, date)),
			investedMinor: toNumber(invested),
			...(same ? { compareMinor: toNumber(same.valueAt(date)) } : {}),
		};
	});
}

/** The calendar months a range touches, each cut to it, oldest first (BR-F07-25). */
function monthsIn(data: PortfolioData, { from, to }: DateRange): SeriesMonth[] {
	const first = monthOf(from);
	return monthsStarting(first, monthsFrom(first, monthOf(to)) + 1).map((month) => {
		const [firstDay, lastDay] = [firstDayOf(month), lastDayOf(month)];
		const { bought, sold, change, end } = changeIn(data, {
			from: firstDay < from ? from : firstDay,
			to: lastDay > to ? to : lastDay,
		});
		return {
			month,
			boughtMinor: toNumber(bought),
			soldMinor: toNumber(sold),
			changeMinor: toNumber(change),
			valueMinor: toNumber(end),
		};
	});
}

/** What the chart and its table draw for a range: every day, every month and the range's trades,
 * oldest first (F07 section 11). Without a portfolio there is nothing to draw (BR-F07-29). */
export function portfolioSeries(
	data: PortfolioData,
	{ from, to }: DateRange,
	compare?: CompareAsset,
): PortfolioSeries {
	if (data.trades.length === 0)
		return { from, to, points: [], months: [], trades: [] };
	return {
		from,
		to,
		points: pointsIn(data, { from, to }, compare),
		months: monthsIn(data, { from, to }),
		trades: data.trades
			.filter((trade) => trade.date >= from && trade.date <= to)
			.map((trade) => tradeItem(data, trade)),
	};
}
