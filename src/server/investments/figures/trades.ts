import "server-only";
import { monthOf } from "@/lib/budgets/months";
import { compareCodeUnits } from "@/lib/compare";
import type { TradeItem, TradeMonth } from "@/lib/investments/answers";
import { type PortfolioData, tradeItem } from "./portfolio";

/** Every trade on or before `to`, the newest day first, and within a day by asset key, then id
 * (BR-F07-26). */
export function newestTrades(data: PortfolioData, to: string): TradeItem[] {
	return (
		data.trades
			.filter((trade) => trade.date <= to)
			.map((trade) => tradeItem(data, trade))
			// They come by date, key and id; a stable sort by date alone keeps the other two.
			.sort((a, b) => compareCodeUnits(b.date, a.date))
	);
}

/** The buys and sells up to `to` by month, newest first, with each month's totals. A month
 * without a trade is left out. */
export function tradeMonths(data: PortfolioData, to: string): TradeMonth[] {
	const months: TradeMonth[] = [];
	for (const trade of newestTrades(data, to)) {
		const month = monthOf(trade.date);
		let last = months.at(-1);
		if (last?.month !== month)
			months.push(
				(last = {
					month,
					boughtMinor: 0,
					boughtWithoutMonthlyMinor: 0,
					soldMinor: 0,
					trades: [],
				}),
			);
		last.trades.push(trade);
		if (trade.side === "sell") last.soldMinor += trade.flowMinor;
		else {
			last.boughtMinor += trade.flowMinor;
			if (!trade.monthly) last.boughtWithoutMonthlyMinor += trade.flowMinor;
		}
	}
	return months;
}
