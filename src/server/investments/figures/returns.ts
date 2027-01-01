import "server-only";
import type { DateRange } from "@/lib/investments/ranges";
import {
	dayBefore,
	type PortfolioData,
	tenthsOf,
	unitsHeld,
	valueAt,
	worthOf,
	ZERO,
} from "./portfolio";

/**
 * The time-weighted return of a range in tenths of a percent, or `null` when nothing was held in
 * it (BR-F07-11). New money doesn't move it: the range is split at every day with a trade, and
 * each part's growth is multiplied with the next.
 *
 * A part runs from one close, after that day's trades, to the next, before that day's trades. The
 * product stays an exact fraction and is rounded once.
 */
export function timeWeightedReturn(
	data: PortfolioData,
	{ from, to }: DateRange,
): number | null {
	const splits = new Set(
		data.trades
			.filter((trade) => trade.date >= from && trade.date <= to)
			.map((trade) => trade.date),
	);
	let [ends, starts] = [BigInt(1), BigInt(1)];
	let measured = false;
	let opened = dayBefore(from);
	// The last part ends at the close of `to`. After a trade on `to` itself nothing is left to
	// grow, and the part from that close to itself is a factor of exactly 1.
	for (const closes of [...splits, to]) {
		const start = valueAt(data, opened);
		if (start > ZERO) {
			ends *= worthOf(data, unitsHeld(data, opened), closes);
			starts *= start;
			measured = true;
		}
		opened = closes;
	}
	return measured ? tenthsOf(ends - starts, starts) : null;
}
