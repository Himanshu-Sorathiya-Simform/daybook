import "server-only";
import { compareCodeUnits } from "@/lib/compare";
import type { CurrencyCode } from "@/lib/currency";
import type { AssetName, TradeItem } from "@/lib/investments/answers";
import { type AssetType, QUANTITY_SCALES } from "@/lib/investments/assets";
import type { DateRange } from "@/lib/investments/ranges";
import { shiftDays } from "@/lib/time";
import { moneyFromUnits, roundedDivision } from "../money";
import type { DatedPrice } from "../prices";
import { unitsText } from "../units";

export const ZERO = BigInt(0);
const THOUSAND = BigInt(1_000);

/** A trade as it is stored. `units` counts the asset's smallest part, 10^−scale of a whole one. */
export type StoredTrade = {
	id: string;
	assetKey: string;
	date: string;
	side: "buy" | "sell";
	units: bigint;
};

/** A trade with its money (BR-F07-08): its units at its own day's price, rounded once. */
export type Trade = StoredTrade & {
	flow: bigint;
	/** Above zero for a buy and below for a sell. */
	signedUnits: bigint;
	signedFlow: bigint;
};

/** One user's trades and the prices their figures need, as `loadPortfolio` reads them. */
export type PortfolioData = {
	currency: CurrencyCode;
	/** The user's current date. */
	today: string;
	/** Every asset the trades name, and the compared one. */
	assets: ReadonlyMap<string, AssetName>;
	/** By date, then asset key, then id, so every answer keeps one order. */
	trades: readonly Trade[];
	/** Each asset's prices, oldest first. A day between two of them has the earlier one's. */
	prices: ReadonlyMap<string, readonly DatedPrice[]>;
};

export const scaleOf = (type: AssetType) => QUANTITY_SCALES[type];

/** The latest price dated on or before `date` (BR-F07-03), or `null` when there is none. */
export function priceAt(
	prices: PortfolioData["prices"],
	assetKey: string,
	date: string,
): DatedPrice | null {
	const list = prices.get(assetKey) ?? [];
	let [low, high] = [0, list.length];
	while (low < high) {
		const middle = (low + high) >> 1;
		if (list[middle]!.date <= date) low = middle + 1;
		else high = middle;
	}
	return list[low - 1] ?? null;
}

/** What `units` of an asset are worth at the close of `date`: 0 without a price. */
export function worth(
	{
		assets,
		prices,
		currency,
	}: Pick<PortfolioData, "assets" | "prices" | "currency">,
	assetKey: string,
	units: bigint,
	date: string,
): bigint {
	const price = priceAt(prices, assetKey, date);
	if (!price) return ZERO;
	const { type } = assets.get(assetKey)!;
	return moneyFromUnits(units, scaleOf(type), price.basePrice, currency);
}

/** The data the figures work on: the stored trades with their money, in order. */
export function portfolioData(
	stored: Omit<PortfolioData, "trades"> & { trades: readonly StoredTrade[] },
): PortfolioData {
	const trades = stored.trades
		.map((trade): Trade => {
			const flow = worth(stored, trade.assetKey, trade.units, trade.date);
			const buys = trade.side === "buy";
			return {
				...trade,
				flow,
				signedUnits: buys ? trade.units : -trade.units,
				signedFlow: buys ? flow : -flow,
			};
		})
		.sort(
			(a, b) =>
				compareCodeUnits(a.date, b.date)
				|| compareCodeUnits(a.assetKey, b.assetKey)
				|| compareCodeUnits(a.id, b.id),
		);
	return { ...stored, trades };
}

/** The same data with the trades of one asset alone. */
export function onlyAsset(data: PortfolioData, assetKey: string): PortfolioData {
	return {
		...data,
		trades: data.trades.filter((trade) => trade.assetKey === assetKey),
	};
}

/** The units held of each asset at the close of `date`. One that is sold out has 0. */
export function unitsHeld(
	{ trades }: PortfolioData,
	date: string,
): Map<string, bigint> {
	const held = new Map<string, bigint>();
	for (const trade of trades) {
		if (trade.date > date) break;
		held.set(
			trade.assetKey,
			(held.get(trade.assetKey) ?? ZERO) + trade.signedUnits,
		);
	}
	return held;
}

/** What `held` is worth at the close of `date`, each asset rounded once (BR-F07-07). */
export function worthOf(
	data: PortfolioData,
	held: ReadonlyMap<string, bigint>,
	date: string,
): bigint {
	let total = ZERO;
	for (const [assetKey, units] of held)
		total += worth(data, assetKey, units, date);
	return total;
}

/** The portfolio's value at the close of `date` (BR-F07-07). */
export const valueAt = (data: PortfolioData, date: string): bigint =>
	worthOf(data, unitsHeld(data, date), date);

/** What was bought and sold from `from` to `to`, both counted (BR-F07-20). */
export function flowsIn(
	{ trades }: PortfolioData,
	{ from, to }: DateRange,
): { bought: bigint; sold: bigint; net: bigint } {
	let [bought, sold] = [ZERO, ZERO];
	for (const { date, side, flow } of trades) {
		if (date < from || date > to) continue;
		if (side === "buy") bought += flow;
		else sold += flow;
	}
	return { bought, sold, net: bought - sold };
}

/** The growth of a range that is not new money (BR-F07-09), with the values it lies between. */
export function changeIn(data: PortfolioData, range: DateRange) {
	const start = valueAt(data, dayBefore(range.from));
	const end = valueAt(data, range.to);
	const flows = flowsIn(data, range);
	return { start, end, ...flows, change: end - start - flows.net };
}

/** The money put in by the close of `date` (BR-F07-19). */
export function investedBy({ trades }: PortfolioData, date: string): bigint {
	let total = ZERO;
	for (const trade of trades) {
		if (trade.date > date) break;
		total += trade.signedFlow;
	}
	return total;
}

export const dayBefore = (date: string) => shiftDays(date, -1);

/** `part ÷ whole` in tenths of a percent, or `null` for "—" when `whole` is 0 (MON-8). */
export function tenthsOf(part: bigint, whole: bigint): number | null {
	return whole === ZERO ? null : toNumber(roundedDivision(part * THOUSAND, whole));
}

/** A figure as the number JSON carries. Every amount is far below the limit (MON-5); one that is
 * not fails rather than arrive changed. */
export function toNumber(value: bigint): number {
	const number = Number(value);
	if (!Number.isSafeInteger(number))
		throw new RangeError("A figure is too large to send exactly.");
	return number;
}

/** A trade as the answers carry it. A fund is only ever bought by the monthly buys (BR-F07-26). */
export function tradeItem({ assets }: PortfolioData, trade: Trade): TradeItem {
	const { type } = assets.get(trade.assetKey)!;
	return {
		id: trade.id,
		date: trade.date,
		assetKey: trade.assetKey,
		side: trade.side,
		quantity: unitsText(trade.units, scaleOf(type)),
		flowMinor: toNumber(trade.flow),
		monthly: type === "mutual_fund" && trade.side === "buy",
	};
}

/** The names of `keys`, each once, by key. */
export function namesOf(
	{ assets }: PortfolioData,
	keys: Iterable<string>,
): AssetName[] {
	return [...new Set(keys)].sort(compareCodeUnits).map((key) => assets.get(key)!);
}

/** The latest stored price date on or before `to` among `keys`, or `null` (F07 section 11). */
export function asOfPriceDate(
	{ prices }: PortfolioData,
	keys: Iterable<string>,
	to: string,
): string | null {
	let latest: string | null = null;
	for (const key of keys) {
		const price = priceAt(prices, key, to);
		if (price && (latest === null || price.date > latest)) latest = price.date;
	}
	return latest;
}

/** The assets with a trade on or before `to`: those a figure at `to` values. */
export const tradedBy = ({ trades }: PortfolioData, to: string): Set<string> =>
	new Set(
		trades.filter((trade) => trade.date <= to).map((trade) => trade.assetKey),
	);
