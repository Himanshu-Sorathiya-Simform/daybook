import type { CurrencyCode } from "@/lib/currency";
import type { AssetName } from "@/lib/investments/answers";
import { shiftDays } from "@/lib/time";
import { CATALOG } from "../../catalog";
import { generatePortfolio } from "../../generate";
import { type DatedPrice, priceOn } from "../../prices";
import { type PortfolioData, portfolioData, type StoredTrade } from "../portfolio";

/** The portfolios the figure tests share. */

export const big = (value: number | string) => BigInt(value);

const NAMES = new Map<string, AssetName>(
	CATALOG.map(({ key, symbol, name, type }) => [key, { key, symbol, name, type }]),
);

/** The golden fixture (docs/03-golden-dataset.md, Investments; F07 section 5). */
export const GOLDEN_MIX: AssetName = {
	key: "golden-mix",
	symbol: "MIX",
	name: "Mock Index ETF (golden)",
	type: "etf",
};

export type ShortTrade = readonly [
	assetKey: string,
	date: string,
	side: "buy" | "sell",
	units: number | string | bigint,
];

const stored = (trades: readonly ShortTrade[]): StoredTrade[] =>
	trades.map(([assetKey, date, side, units], index) => ({
		id: `trade-${String(index).padStart(3, "0")}`,
		assetKey,
		date,
		side,
		units: BigInt(units),
	}));

/** A portfolio of hand-made trades and prices, in 10^-8 USD. */
export function handMade(
	trades: readonly ShortTrade[],
	prices: Record<
		string,
		readonly (readonly [date: string, price: number | string])[]
	>,
	{
		currency = "USD",
		today = "2026-11-02",
	}: { currency?: CurrencyCode; today?: string } = {},
): PortfolioData {
	return portfolioData({
		currency,
		today,
		assets: new Map([...NAMES, [GOLDEN_MIX.key, GOLDEN_MIX]]),
		trades: stored(trades),
		prices: new Map(
			Object.entries(prices).map(([key, list]) => [
				key,
				list.map(([date, price]) => ({ date, basePrice: BigInt(price) })),
			]),
		),
	});
}

/** A catalog asset's price on every day from `from` to `to`. */
function everyPrice(key: string, from: string, to: string): DatedPrice[] {
	const asset = CATALOG.find((each) => each.key === key)!;
	const prices: DatedPrice[] = [];
	for (let date = from; date <= to; date = shiftDays(date, 1))
		prices.push({ date, basePrice: priceOn(asset, date) });
	return prices;
}

/** The golden account's portfolio, with both compared assets. */
export const golden = (
	currency: CurrencyCode = "INR",
	today = "2026-11-02",
): PortfolioData => {
	const compared = (key: string) =>
		everyPrice(key, "2026-09-30", today).map(
			({ date, basePrice }) => [date, String(basePrice)] as const,
		);
	return handMade(
		[
			["golden-mix", "2026-09-30", "buy", 10],
			["golden-mix", "2026-10-15", "buy", 10],
		],
		{
			"golden-mix": [
				["2026-09-30", 120_481_928],
				["2026-10-15", 132_530_120],
				["2026-10-31", 119_277_108],
			],
			lqf: compared("lqf"),
			mix: compared("mix"),
		},
		{ currency, today },
	);
};

const known = new Map<string, readonly DatedPrice[]>();

/** The portfolio the generator gives `seed`, with every price from its first trade to 2 November
 * 2026, and `today` as the user's date. */
export function generated(
	seed: string,
	currency: CurrencyCode = "INR",
	{ onboardedOn = "2026-09-01", today = "2026-11-02" } = {},
): PortfolioData {
	const trades = generatePortfolio(seed, onboardedOn);
	const keys = new Set([...trades.map((trade) => trade.assetKey), "lqf", "mix"]);
	for (const key of keys)
		if (!known.has(key))
			known.set(key, everyPrice(key, "2024-06-01", "2026-11-02"));
	return portfolioData({
		currency,
		today,
		assets: NAMES,
		trades: stored(
			trades.map(
				({ assetKey, date, side, units }) =>
					[assetKey, date, side, units] as const,
			),
		),
		prices: new Map([...keys].map((key) => [key, known.get(key)!])),
	});
}

export const EMPTY = handMade([], {});
