import "server-only";
import type { AssetType } from "@/lib/investments/assets";

/** The first day with prices (BR-F07-01). */
export const ORIGIN_DATE = "2020-01-01";

/** One of the 24 fictional assets (F07 section 3, D-272). */
export type CatalogAsset = {
	/** The stable identifier: the lowercase symbol. */
	key: string;
	symbol: string;
	name: string;
	type: AssetType;
	/** Its place within its type, 1 to 6, which the portfolio generator picks by. */
	position: number;
	/** The price on the origin date, in 10⁻⁸ USD. */
	originPrice: bigint;
	/** What its price gains on an average day, in parts per million. */
	drift: number;
	/** How far a day's price swings, in parts per million. */
	volatility: number;
};

const MOVES = {
	stock: { drift: 250, volatility: 15_000 },
	etf: { drift: 200, volatility: 9_000 },
	crypto: { drift: 1_000, volatility: 30_000 },
	mutual_fund: { drift: 220, volatility: 7_000 },
} as const satisfies Record<AssetType, { drift: number; volatility: number }>;

/** 10⁻⁸ USD in one US cent. */
const UNITS_PER_CENT = BigInt(1_000_000);

/** The assets of one type from `[symbol, name, origin price in US cents]`, in order. */
function ofType(
	type: AssetType,
	rows: readonly (readonly [symbol: string, name: string, cents: number])[],
): CatalogAsset[] {
	return rows.map(([symbol, name, cents], index) => ({
		key: symbol.toLowerCase(),
		symbol,
		name,
		type,
		position: index + 1,
		originPrice: BigInt(cents) * UNITS_PER_CENT,
		...MOVES[type],
	}));
}

/** The catalog. The migration writes the same rows to `app.assets`, without the drift and
 * volatility, which only the price generator reads; a test compares the two. Changing a value
 * here changes every price and portfolio, so it never changes. */
export const CATALOG: readonly CatalogAsset[] = [
	...ofType("stock", [
		["NWT", "Northwind Tech", 18_200],
		["CTR", "Contoso Retail", 6_450],
		["FBE", "Fabrikam Energy", 4_120],
		["TSA", "Tailspin Air", 2_380],
		["LWH", "Litware Health", 11_800],
		["ADW", "Adventure Works", 7_740],
	]),
	...ofType("etf", [
		["MIX", "Mock Index ETF", 10_000],
		["GBE", "Global Bond ETF", 5_200],
		["GEE", "Green Energy ETF", 3_460],
		["TLE", "Tech Leaders ETF", 14_500],
		["DVE", "Dividend ETF", 6_130],
		["EME", "Emerging Markets ETF", 2_890],
	]),
	...ofType("crypto", [
		["AUC", "Aurum Coin", 4_200_000],
		["NBT", "Nimbus Token", 260_000],
		["LMC", "Lumen Coin", 14_000],
		["QTZ", "Quartz", 2_200],
		["PBL", "Pebble", 120],
		["ZPH", "Zephyr", 8],
	]),
	...ofType("mutual_fund", [
		["SGF", "Steady Growth Fund", 2_400],
		["BAF", "Balanced Advantage Fund", 1_850],
		["LQF", "Liquid Fund", 1_000],
		["SCF", "Small Cap Fund", 3_120],
		["IF5", "Index Fund 500", 5_600],
		["TSF", "Tax Saver Fund", 1_270],
	]).map((asset) =>
		// A liquid fund barely moves (D-272).
		asset.key === "lqf" ? { ...asset, drift: 150, volatility: 300 } : asset,
	),
];
