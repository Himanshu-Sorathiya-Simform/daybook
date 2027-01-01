import "server-only";
import { sql } from "drizzle-orm";
import type { AssetName, CompareAsset } from "@/lib/investments/answers";
import {
	type DateRange,
	type DatesChoice,
	resolveDates,
} from "@/lib/investments/ranges";
import { CATALOG } from "../../investments/catalog";
import {
	dayBefore,
	type PortfolioData,
	portfolioData,
	scaleOf,
	type StoredTrade,
} from "../../investments/figures/portfolio";
import type { DatedPrice } from "../../investments/prices";
import { unitsFrom } from "../../investments/units";
import type { ProfiledContext } from "../context";
import { badParams } from "../transactions/query";
import type { Tx } from "../with-user";

export type LoadOptions = {
	/** Also load what the same money in this asset needs (BR-F07-24). */
	compare?: CompareAsset | undefined;
	/** Load this asset's price for every day since its first trade, and the others' only where
	 * their value needs one (BR-F07-27). */
	asset?: string | undefined;
};

/** The user's trades and the prices their figures need, and the dates that were asked for. */
export type LoadedPortfolio = { data: PortfolioData; dates: DateRange };

type TradeRow = {
	id: string;
	assetKey: string;
	date: string;
	side: StoredTrade["side"];
	quantity: string;
	symbol: string;
	name: string;
	type: AssetName["type"];
};

/** Every trade of the user with its asset: at most 76 (BR-F07-26). */
async function readTrades(tx: Tx) {
	const { rows } = await tx.execute<TradeRow>(
		sql`SELECT trade.id, trade.asset_key AS "assetKey", trade.trade_date::text AS date,
				trade.side, trade.quantity::text AS quantity, asset.symbol, asset.name, asset.type
			FROM app.investment_trades AS trade
			JOIN app.assets AS asset ON asset.key = trade.asset_key
			ORDER BY trade.trade_date, trade.asset_key, trade.id`,
	);
	const assets = new Map(
		rows.map(({ assetKey, symbol, name, type }) => [
			assetKey,
			{ key: assetKey, symbol, name, type },
		]),
	);
	const trades = rows.map(
		({ id, assetKey, date, side, quantity, type }): StoredTrade => ({
			id,
			assetKey,
			date,
			side,
			units: unitsFrom(quantity, scaleOf(type)),
		}),
	);
	return { assets, trades };
}

/** Which prices to read: every one after `after` up to `through` for each window, and for each
 * point the latest on or before its day. */
type Wanted = {
	windows: { key: string; after: string; through: string }[];
	points: { key: string; day: string }[];
};

/** The prices `wanted` names, oldest first for each asset, each once, in one statement. The
 * primary key `(asset_key, date)` serves both halves. */
async function readPrices(
	tx: Tx,
	{ windows, points }: Wanted,
): Promise<Map<string, DatedPrice[]>> {
	const { rows } = await tx.execute<{ key: string; date: string; price: string }>(
		sql`SELECT price.asset_key AS key, price.date::text AS date, price.base_price::text AS price
			FROM (
				SELECT stored.asset_key, stored.date, stored.base_price
				FROM jsonb_to_recordset(${JSON.stringify(windows)}::jsonb)
					AS wanted(key text, after date, through date)
				JOIN app.asset_prices AS stored ON stored.asset_key = wanted.key
					AND stored.date > wanted.after AND stored.date <= wanted.through
				UNION
				SELECT latest.asset_key, latest.date, latest.base_price
				FROM jsonb_to_recordset(${JSON.stringify(points)}::jsonb) AS wanted(key text, day date)
				CROSS JOIN LATERAL (
					SELECT stored.asset_key, stored.date, stored.base_price
					FROM app.asset_prices AS stored
					WHERE stored.asset_key = wanted.key AND stored.date <= wanted.day
					ORDER BY stored.date DESC LIMIT 1
				) AS latest
			) AS price
			ORDER BY price.date`,
	);
	const prices = new Map<string, DatedPrice[]>();
	for (const { key, date, price } of rows) {
		const list = prices.get(key) ?? [];
		list.push({ date, basePrice: BigInt(price) });
		prices.set(key, list);
	}
	return prices;
}

/** What the figures of a range read: each asset's prices in it with the last one before it, which
 * the start value takes, and the price of each trade's own day. */
function wantedFor(
	trades: readonly StoredTrade[],
	{ from, to }: DateRange,
	{ compare, asset }: LoadOptions,
): Wanted {
	const start = dayBefore(from);
	const after = (key: string): string => {
		if (!asset) return start;
		// The others only need their value at the end, for the holding's share of the whole. The
		// point below gives it, and their window is empty.
		if (key !== asset) return to;
		return trades.find((trade) => trade.assetKey === asset)!.date;
	};
	const traded = [...new Set(trades.map((trade) => trade.assetKey))];
	const windows = [...traded, ...(compare ? [compare] : [])].map((key) => ({
		key,
		after: after(key),
		through: to,
	}));
	return {
		windows,
		points: [
			...windows.map(({ key, after }) => ({ key, day: after })),
			...trades.map(({ assetKey, date }) => ({ key: assetKey, day: date })),
			...(compare ?
				trades.map(({ date }) => ({ key: compare, day: date }))
			:	[]),
		],
	};
}

/**
 * Reads one user's portfolio for a range, in two statements (F07 BR-F07-16): the trades, then
 * the prices they need. The dates are resolved between the two, because `all` starts on the first
 * trade. Dates that are no range are 400 `bad_request` naming `from`. Without a trade there are
 * no prices to read, and one statement runs.
 */
export async function loadPortfolio(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
	options: LoadOptions = {},
): Promise<LoadedPortfolio> {
	const { assets, trades } = await readTrades(tx);
	const dates = resolveDates(choice, ctx.today, trades[0]?.date ?? null);
	if (!dates) throw badParams(["from"]);
	const prices =
		trades.length > 0 ?
			await readPrices(tx, wantedFor(trades, dates, options))
		:	new Map<string, DatedPrice[]>();
	if (options.compare) {
		const { key, symbol, name, type } = CATALOG.find(
			(asset) => asset.key === options.compare,
		)!;
		assets.set(key, { key, symbol, name, type });
	}
	return {
		dates,
		data: portfolioData({
			currency: ctx.profile.currency,
			today: ctx.today,
			assets,
			trades,
			prices,
		}),
	};
}
