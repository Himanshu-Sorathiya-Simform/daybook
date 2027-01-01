import type { Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { AssetType } from "./assets";
import type { DateRange } from "./ranges";

/** What the investment endpoints answer (F07 section 11). Every amount is in whole minor units of
 * `currency`, and every percentage in tenths of a percent, `null` where the page shows "—". */

/** An asset an answer mentions, so the page can name it (D-725). */
export type AssetName = {
	key: string;
	symbol: string;
	name: string;
	type: AssetType;
};

/** What the answers with money share. */
export type InvestmentsBase = {
	currency: CurrencyCode;
	/** The latest stored price date on or before the end, among the assets the answer values;
	 * `null` when it values none. The answer goes stale by it (BR-F07-18). */
	asOfPriceDate: string | null;
};

/** One type's part of the value (BR-F07-12). */
export type TypeShare = {
	type: AssetType;
	valueMinor: number;
	shareTenths: number;
};

/** What one asset added to the change of a range, or took from it (BR-F07-23). */
export type Contribution = { assetKey: string; changeMinor: number };

/** The figures of a range from `from` to `to`, both counted. */
export type PortfolioFigures = DateRange & {
	valueMinor: number;
	/** The value at the close of the day before `from`. */
	startValueMinor: number;
	boughtMinor: number;
	soldMinor: number;
	netFlowsMinor: number;
	/** The growth that is not new money (BR-F07-09). */
	changeMinor: number;
	changeTenths: number | null;
	/** The time-weighted return (BR-F07-11). */
	twrTenths: number | null;
	costMinor: number;
	gainMinor: number;
	gainTenths: number | null;
	realizedMinor: number;
	/** The money put in by `to` (BR-F07-19). */
	investedMinor: number;
	/** Since yesterday; `null` when `to` is not today (BR-F07-22). */
	dayChangeMinor: number | null;
	/** Types with a value, in the page's order. */
	allocation: TypeShare[];
	/** The largest gain first, the largest loss last. */
	contributions: Contribution[];
	/** The user's first trade, whatever the range. */
	firstTradeDate: string | null;
};

export type SummaryAnswer = PortfolioFigures
	& InvestmentsBase & { assets: AssetName[] };

/** A buy or sell (BR-F07-26). */
export type TradeItem = {
	id: string;
	date: string;
	assetKey: string;
	side: "buy" | "sell";
	/** An exact decimal, as text (MON-9). */
	quantity: string;
	flowMinor: number;
	/** A mutual fund's buy, which comes every month. */
	monthly: boolean;
};

/** The assets the same money can be compared in (BR-F07-24, D-720). */
export const COMPARE_ASSETS = ["lqf", "mix"] as const;
export type CompareAsset = (typeof COMPARE_ASSETS)[number];

/** The portfolio at the close of one day (BR-F07-14). */
export type SeriesPoint = {
	date: string;
	valueMinor: number;
	investedMinor: number;
	/** What the same money would be worth in the compared asset, when one is asked for. */
	compareMinor?: number;
};

/** One calendar month of a range, cut to it (BR-F07-25). */
export type SeriesMonth = {
	month: Month;
	boughtMinor: number;
	soldMinor: number;
	changeMinor: number;
	/** The value at the month's last day in the range. */
	valueMinor: number;
};

/** The days, months and trades of a range, each oldest first. */
export type PortfolioSeries = DateRange & {
	points: SeriesPoint[];
	months: SeriesMonth[];
	trades: TradeItem[];
};

export type SeriesAnswer = PortfolioSeries
	& InvestmentsBase & { assets: AssetName[] };

/** One asset held at the end of a range (BR-F07-13, BR-F07-21). */
export type Holding = {
	assetKey: string;
	symbol: string;
	name: string;
	type: AssetType;
	quantity: string;
	/** For display only: a value is never worked out from it. */
	priceMinor: number;
	avgCostMinor: number;
	costMinor: number;
	valueMinor: number;
	gainMinor: number;
	gainTenths: number | null;
	realizedMinor: number;
	shareTenths: number;
};

/** A holding with the shape of its price over the range: base prices, not money (BR-F07-28). */
export type HoldingRow = Holding & { priceLine: number[] };

export type HoldingsAnswer = DateRange & InvestmentsBase & { items: HoldingRow[] };

/** One asset the user has traded (BR-F07-27). */
export type AssetFigures = DateRange & {
	asset: AssetName;
	/** `null` when it is not held at the end. */
	holding: Holding | null;
	changeMinor: number;
	/** Its unit price on every day from the user's first trade in it to the end. */
	prices: { date: string; priceMinor: number }[];
	/** Newest first. */
	trades: TradeItem[];
};

export type AssetAnswer = AssetFigures & InvestmentsBase;

/** One month of buys and sells, newest first (BR-F07-26). */
export type TradeMonth = {
	month: Month;
	boughtMinor: number;
	/** What was bought when the monthly buys are hidden. */
	boughtWithoutMonthlyMinor: number;
	soldMinor: number;
	trades: TradeItem[];
};

export type TradesAnswer = {
	to: string;
	months: TradeMonth[];
	assets: AssetName[];
} & InvestmentsBase;
