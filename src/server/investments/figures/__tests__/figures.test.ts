// @vitest-environment node
import { describe, expect, test } from "vitest";

import { assetFigures } from "../asset";
import {
	asOfPriceDate,
	namesOf,
	portfolioData,
	priceAt,
	tenthsOf,
	toNumber,
	tradedBy,
} from "../portfolio";
import { holdingRows, holdingsAt, priceLine } from "../positions";
import { timeWeightedReturn } from "../returns";
import { portfolioSeries } from "../series";
import { contributionsIn, portfolioFigures } from "../summary";
import { newestTrades, tradeMonths } from "../trades";
import { big, EMPTY, golden, GOLDEN_MIX, handMade } from "./portfolios";

const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };
/** `dollars` as a price in 10^-8 USD. */
const usd = (dollars: number) => Math.round(dollars * 100) * 1_000_000;

describe("golden (F07 section 5, docs/03-golden-dataset.md)", () => {
	// AC-F07-01, AC-F07-06
	test("October", () => {
		expect(portfolioFigures(golden(), OCTOBER)).toEqual({
			...OCTOBER,
			valueMinor: 198_000,
			startValueMinor: 100_000,
			boughtMinor: 110_000,
			soldMinor: 0,
			netFlowsMinor: 110_000,
			changeMinor: -12_000,
			changeTenths: -120,
			twrTenths: -10,
			costMinor: 210_000,
			gainMinor: -12_000,
			gainTenths: -57,
			realizedMinor: 0,
			investedMinor: 210_000,
			dayChangeMinor: null,
			allocation: [{ type: "etf", valueMinor: 198_000, shareTenths: 1_000 }],
			contributions: [{ assetKey: "golden-mix", changeMinor: -12_000 }],
			firstTradeDate: "2026-09-30",
		});
	});

	// AC-F07-18
	test("since yesterday: −220.00 on 31 October, 0.00 on 2 November, nothing on a past day", () => {
		expect(
			portfolioFigures(golden("INR", "2026-10-31"), OCTOBER).dayChangeMinor,
		).toBe(-22_000);
		const now = { from: "2026-11-01", to: "2026-11-02" };
		expect(portfolioFigures(golden(), now)).toMatchObject({
			startValueMinor: 198_000,
			boughtMinor: 0,
			changeMinor: 0,
			changeTenths: 0,
			twrTenths: 0,
			valueMinor: 198_000,
			dayChangeMinor: 0,
			contributions: [],
		});
		expect(portfolioFigures(golden(), OCTOBER).dayChangeMinor).toBeNull();
	});

	test("a buy today is no growth since yesterday", () => {
		expect(
			portfolioFigures(golden("INR", "2026-10-15"), {
				from: "2026-10-15",
				to: "2026-10-15",
			}),
		).toMatchObject({ dayChangeMinor: 10_000, changeMinor: 10_000 });
	});

	// AC-F07-01
	test("each day's value and money put in", () => {
		const { points } = portfolioSeries(golden(), {
			from: "2026-09-29",
			to: "2026-11-02",
		});
		expect(points).toHaveLength(35);
		const on = (date: string) => points.find((point) => point.date === date);
		expect(on("2026-09-29")).toEqual({
			date: "2026-09-29",
			valueMinor: 0,
			investedMinor: 0,
		});
		for (const [date, valueMinor, investedMinor] of [
			["2026-09-30", 100_000, 100_000],
			["2026-10-14", 100_000, 100_000],
			["2026-10-15", 220_000, 210_000],
			["2026-10-30", 220_000, 210_000],
			["2026-10-31", 198_000, 210_000],
			["2026-11-02", 198_000, 210_000],
		] as const)
			expect(on(date)).toEqual({ date, valueMinor, investedMinor });
	});

	// AC-F07-17
	test("the same money in the Liquid Fund and the Mock Index ETF", () => {
		const range = { from: "2026-10-31", to: "2026-11-02" };
		const compared = (asset: "lqf" | "mix") =>
			portfolioSeries(golden(), range, asset).points.map(
				(point) => point.compareMinor,
			);
		expect(compared("lqf")).toEqual([210_914, 211_055, 211_015]);
		expect(compared("mix")).toEqual([207_450, 204_356, 204_845]);
	});

	// AC-F07-19
	test("the months from September to 2 November", () => {
		expect(
			portfolioSeries(golden(), { from: "2026-09-01", to: "2026-11-02" })
				.months,
		).toEqual([
			{
				month: "2026-09",
				boughtMinor: 100_000,
				soldMinor: 0,
				changeMinor: 0,
				valueMinor: 100_000,
			},
			{
				month: "2026-10",
				boughtMinor: 110_000,
				soldMinor: 0,
				changeMinor: -12_000,
				valueMinor: 198_000,
			},
			{
				month: "2026-11",
				boughtMinor: 0,
				soldMinor: 0,
				changeMinor: 0,
				valueMinor: 198_000,
			},
		]);
	});

	test("its holding, with a price line that starts at its first price", () => {
		expect(
			holdingRows(golden(), { from: "2026-09-29", to: "2026-10-01" }),
		).toEqual([
			{
				assetKey: "golden-mix",
				symbol: "MIX",
				name: "Mock Index ETF (golden)",
				type: "etf",
				quantity: "10",
				priceMinor: 10_000,
				avgCostMinor: 10_000,
				costMinor: 100_000,
				valueMinor: 100_000,
				gainMinor: 0,
				gainTenths: 0,
				realizedMinor: 0,
				shareTenths: 1_000,
				// AC-F07-36: 29 September has no price, and is left out.
				priceLine: [120_481_928, 120_481_928],
			},
		]);
	});
});

describe("average cost and selling (BR-F07-10, BR-F07-21)", () => {
	// Buys at 100.00 and 110.00, then a sell at 120.00 (F07 section 5).
	const sold = (price: number, units = 5) =>
		handMade(
			[
				["nwt", "2026-01-01", "buy", 10],
				["nwt", "2026-02-01", "buy", 10],
				["nwt", "2026-03-01", "sell", units],
			],
			{
				nwt: [
					["2026-01-01", usd(100)],
					["2026-02-01", usd(110)],
					["2026-03-01", usd(price)],
				],
			},
		);

	// AC-F07-07, AC-F07-16
	test("5 of 20 units take 525.00 of the cost, and 75.00 was gained", () => {
		expect(holdingsAt(sold(120), "2026-03-01")).toMatchObject([
			{
				quantity: "15",
				costMinor: 157_500,
				avgCostMinor: 10_500,
				valueMinor: 180_000,
				gainMinor: 22_500,
				gainTenths: 143,
				realizedMinor: 7_500,
			},
		]);
		expect(
			portfolioFigures(sold(120), { from: "2026-03-01", to: "2026-03-01" }),
		).toMatchObject({
			soldMinor: 60_000,
			netFlowsMinor: -60_000,
			realizedMinor: 7_500,
			investedMinor: 150_000,
		});
	});

	test("the day before the sell nothing was gained by selling", () => {
		expect(holdingsAt(sold(120), "2026-02-28")).toMatchObject([
			{ quantity: "20", costMinor: 210_000, realizedMinor: 0 },
		]);
	});

	// AC-F07-16
	test("selling below the cost loses", () => {
		expect(holdingsAt(sold(80), "2026-03-01")[0]!.realizedMinor).toBe(-12_500);
	});

	test("a sold-out asset leaves the holdings, and its gain stays in the summary", () => {
		const data = sold(120, 20);
		expect(holdingsAt(data, "2026-03-01")).toEqual([]);
		expect(
			portfolioFigures(data, { from: "2026-01-01", to: "2026-03-01" }),
		).toMatchObject({
			valueMinor: 0,
			costMinor: 0,
			gainMinor: 0,
			gainTenths: null,
			realizedMinor: 30_000,
			investedMinor: -30_000,
			changeMinor: 30_000,
			allocation: [],
			contributions: [{ assetKey: "nwt", changeMinor: 30_000 }],
		});
		expect(assetFigures(data, "nwt", OCTOBER)).toMatchObject({
			holding: null,
			changeMinor: 0,
		});
	});

	test("a removed cost is rounded half away from zero", () => {
		const data = handMade(
			[
				["nwt", "2026-01-01", "buy", 2],
				["nwt", "2026-01-02", "buy", 1],
				["nwt", "2026-01-03", "sell", 1],
			],
			// A cost of 0.05 for 2 units and 0.02 for 1: a third of 0.07 is 0.0233.
			{
				nwt: [
					["2026-01-01", 2_500_000],
					["2026-01-02", 2_000_000],
				],
			},
		);
		expect(holdingsAt(data, "2026-01-03")).toMatchObject([
			{ costMinor: 5, avgCostMinor: 3, realizedMinor: 0 },
		]);
	});
});

describe("the time-weighted return (BR-F07-11)", () => {
	const rising = {
		nwt: [
			["2026-01-01", usd(100)],
			["2026-01-10", usd(120)],
			["2026-01-20", usd(90)],
		],
	} as const;

	// AC-F07-06
	test("of one buy is the price's change", () => {
		const data = handMade([["nwt", "2026-01-01", "buy", 3]], rising);
		expect(
			timeWeightedReturn(data, { from: "2026-01-02", to: "2026-01-10" }),
		).toBe(200);
		expect(
			timeWeightedReturn(data, { from: "2026-01-01", to: "2026-01-20" }),
		).toBe(-100);
		expect(
			timeWeightedReturn(data, { from: "2026-01-11", to: "2026-01-20" }),
		).toBe(-250);
	});

	test("isn't moved by money added or taken out", () => {
		const data = handMade(
			[
				["nwt", "2026-01-01", "buy", 3],
				["nwt", "2026-01-10", "buy", 500],
				["nwt", "2026-01-15", "sell", 400],
			],
			rising,
		);
		expect(
			timeWeightedReturn(data, { from: "2026-01-02", to: "2026-01-20" }),
		).toBe(-100);
	});

	test("of the first day alone is 0, and before it there is none", () => {
		const data = handMade([["nwt", "2026-01-05", "buy", 3]], rising);
		expect(
			timeWeightedReturn(data, { from: "2026-01-05", to: "2026-01-05" }),
		).toBe(0);
		expect(
			timeWeightedReturn(data, { from: "2026-01-01", to: "2026-01-04" }),
		).toBeNull();
	});

	test("skips the time nothing was held", () => {
		const data = handMade(
			[
				["nwt", "2026-01-01", "buy", 1],
				["nwt", "2026-01-10", "sell", 1],
				["nwt", "2026-01-20", "buy", 1],
			],
			{
				nwt: [
					["2026-01-01", usd(100)],
					["2026-01-10", usd(110)],
					["2026-01-20", usd(50)],
					["2026-01-30", usd(55)],
				],
			},
		);
		// +10%, nothing, +10%: 21.0%.
		expect(
			timeWeightedReturn(data, { from: "2026-01-01", to: "2026-01-30" }),
		).toBe(210);
	});

	test("rounds once, at the end", () => {
		// 1.0005 twice is 1.00100025: +0.1%. Rounding each part first would give +0.2%.
		const data = handMade(
			[
				["nwt", "2026-01-01", "buy", 1_000],
				["nwt", "2026-01-02", "buy", 1],
			],
			{
				nwt: [
					["2026-01-01", "1000000000000"],
					["2026-01-02", "1000500000000"],
					["2026-01-03", "1001000250000"],
				],
			},
		);
		expect(
			timeWeightedReturn(data, { from: "2026-01-01", to: "2026-01-03" }),
		).toBe(1);
	});
});

describe("ranges around the first trade", () => {
	const data = handMade([["nwt", "2026-01-05", "buy", 2]], {
		nwt: [
			["2026-01-01", usd(100)],
			["2026-01-08", usd(130)],
		],
	});

	test("before it every figure is 0 or none, and the first trade is still named", () => {
		expect(
			portfolioFigures(data, { from: "2025-12-01", to: "2026-01-04" }),
		).toEqual({
			from: "2025-12-01",
			to: "2026-01-04",
			valueMinor: 0,
			startValueMinor: 0,
			boughtMinor: 0,
			soldMinor: 0,
			netFlowsMinor: 0,
			changeMinor: 0,
			changeTenths: null,
			twrTenths: null,
			costMinor: 0,
			gainMinor: 0,
			gainTenths: null,
			realizedMinor: 0,
			investedMinor: 0,
			dayChangeMinor: null,
			allocation: [],
			contributions: [],
			firstTradeDate: "2026-01-05",
		});
	});

	// AC-F07-06
	test("over it the change is everything since, without a percentage", () => {
		expect(
			portfolioFigures(data, { from: "2026-01-01", to: "2026-01-08" }),
		).toMatchObject({
			startValueMinor: 0,
			boughtMinor: 20_000,
			changeMinor: 6_000,
			changeTenths: null,
			twrTenths: 300,
		});
	});

	test("starting on it, the buy is a flow inside the range", () => {
		expect(
			portfolioFigures(data, { from: "2026-01-05", to: "2026-01-05" }),
		).toMatchObject({ startValueMinor: 0, boughtMinor: 20_000, changeMinor: 0 });
	});

	test("starting the day after it, it is in the start value", () => {
		expect(
			portfolioFigures(data, { from: "2026-01-06", to: "2026-01-08" }),
		).toMatchObject({
			startValueMinor: 20_000,
			boughtMinor: 0,
			changeMinor: 6_000,
			changeTenths: 300,
		});
	});
});

// BR-F07-29
test("an account without a trade has zeros and nothing else", () => {
	const today = { from: "2026-11-02", to: "2026-11-02" };
	expect(portfolioFigures(EMPTY, today)).toMatchObject({
		valueMinor: 0,
		changeTenths: null,
		twrTenths: null,
		gainTenths: null,
		dayChangeMinor: 0,
		allocation: [],
		contributions: [],
		firstTradeDate: null,
	});
	// BR-F07-29, AC-F07-23
	for (const compare of [undefined, "mix"] as const)
		expect(
			portfolioSeries(EMPTY, { from: "2025-11-03", to: today.to }, compare),
		).toEqual({
			from: "2025-11-03",
			to: today.to,
			points: [],
			months: [],
			trades: [],
		});
	expect(holdingRows(EMPTY, today)).toEqual([]);
	expect(tradeMonths(EMPTY, today.to)).toEqual([]);
	expect(assetFigures(EMPTY, "nwt", today)).toBeNull();
	expect(asOfPriceDate(EMPTY, tradedBy(EMPTY, today.to), today.to)).toBeNull();
});

describe("the series' trades", () => {
	const data = handMade(
		[
			["nwt", "2026-09-30", "buy", 1],
			["nwt", "2026-10-01", "buy", 2],
			["nwt", "2026-10-31", "buy", 3],
			["nwt", "2026-11-01", "buy", 4],
		],
		{ nwt: [["2026-09-30", usd(100)]] },
	);
	const dates = (from: string, to: string) =>
		portfolioSeries(data, { from, to }).trades.map((trade) => trade.date);

	test("are the range's, both ends counted", () => {
		expect(dates("2026-10-01", "2026-10-31")).toEqual([
			"2026-10-01",
			"2026-10-31",
		]);
		expect(dates("2026-10-02", "2026-10-30")).toEqual([]);
		expect(dates("2026-09-01", "2026-11-02")).toHaveLength(4);
	});
});

describe("orders (AC-F07-35)", () => {
	const flat = (date: string) => [[date, usd(10)]] as const;
	const data = handMade(
		[
			["tsa", "2026-01-02", "buy", 5],
			["ctr", "2026-01-02", "buy", 5],
			["nwt", "2026-01-02", "buy", 9],
			["sgf", "2026-01-02", "buy", 1_000],
			["auc", "2026-01-02", "buy", 100_000_000],
			["ctr", "2026-01-02", "buy", 1],
			["tsa", "2026-01-03", "buy", 1],
		],
		{
			tsa: [...flat("2026-01-01"), ["2026-01-05", usd(12)]],
			ctr: [...flat("2026-01-01"), ["2026-01-05", usd(12)]],
			nwt: [...flat("2026-01-01"), ["2026-01-05", usd(4)]],
			sgf: flat("2026-01-01"),
			auc: [...flat("2026-01-01"), ["2026-01-05", usd(90)]],
		},
	);
	const range = { from: "2026-01-02", to: "2026-01-05" };

	test("holdings from the largest value, ties by key", () => {
		expect(
			holdingsAt(data, "2026-01-05").map((each) => [
				each.assetKey,
				each.valueMinor,
			]),
		).toEqual([
			["auc", 9_000],
			["ctr", 7_200],
			["tsa", 7_200],
			["nwt", 3_600],
			["sgf", 1_000],
		]);
	});

	test("contributions from the largest gain to the largest loss, ties by key, none of 0", () => {
		expect(contributionsIn(data, range)).toEqual([
			{ assetKey: "auc", changeMinor: 8_000 },
			{ assetKey: "ctr", changeMinor: 1_200 },
			{ assetKey: "tsa", changeMinor: 1_200 },
			{ assetKey: "nwt", changeMinor: -5_400 },
		]);
	});

	test("types in the page's order: funds before crypto", () => {
		expect(
			portfolioFigures(data, range).allocation.map((each) => [
				each.type,
				each.valueMinor,
				each.shareTenths,
			]),
		).toEqual([
			["stock", 18_000, 643],
			["mutual_fund", 1_000, 36],
			["crypto", 9_000, 321],
		]);
	});

	test("trades by day, key and id: oldest first in the series, newest first elsewhere", () => {
		const ids = (trades: { id: string }[]) =>
			trades.map((trade) => Number(trade.id.slice(-3)));
		expect(ids(portfolioSeries(data, range).trades)).toEqual([
			4, 1, 5, 2, 3, 0, 6,
		]);
		expect(ids(newestTrades(data, "2026-01-05"))).toEqual([6, 4, 1, 5, 2, 3, 0]);
		expect(ids(assetFigures(data, "tsa", range)!.trades)).toEqual([6, 0]);
		expect(ids(assetFigures(data, "ctr", range)!.trades)).toEqual([1, 5]);
	});

	test("don't depend on the order the trades were read in", () => {
		const backwards = portfolioData({
			...data,
			trades: [...data.trades].reverse(),
		});
		expect(backwards.trades).toEqual(data.trades);
	});
});

describe("prices", () => {
	const data = handMade([["nwt", "2026-01-01", "buy", 2]], {
		nwt: [
			["2026-01-03", usd(10)],
			["2026-01-05", usd(20)],
			["2026-01-09", usd(30)],
		],
	});

	// AC-F07-36
	test("a day takes the latest one on or before it", () => {
		const on = (date: string) => priceAt(data.prices, "nwt", date)?.date ?? null;
		expect(on("2026-01-02")).toBeNull();
		expect(on("2026-01-03")).toBe("2026-01-03");
		expect(on("2026-01-04")).toBe("2026-01-03");
		expect(on("2026-01-05")).toBe("2026-01-05");
		expect(on("2026-01-08")).toBe("2026-01-05");
		expect(on("2026-01-09")).toBe("2026-01-09");
		expect(on("2027-01-01")).toBe("2026-01-09");
		expect(priceAt(data.prices, "ctr", "2027-01-01")).toBeNull();
	});

	test("without one the holding is worth 0, and has a share of 0", () => {
		expect(holdingsAt(data, "2026-01-02")).toMatchObject([
			{
				quantity: "2",
				priceMinor: 0,
				valueMinor: 0,
				costMinor: 0,
				gainTenths: null,
				shareTenths: 0,
			},
		]);
		expect(
			portfolioFigures(data, { from: "2026-01-01", to: "2026-01-02" }),
		).toMatchObject({ valueMinor: 0, twrTenths: null, allocation: [] });
	});

	test("the latest price date is the newest among the assets named, up to the end", () => {
		const two = handMade([], {
			nwt: [
				["2026-01-03", 100],
				["2026-01-07", 100],
			],
			ctr: [["2026-01-05", 100]],
		});
		expect(asOfPriceDate(two, ["nwt", "ctr"], "2026-01-09")).toBe("2026-01-07");
		expect(asOfPriceDate(two, ["ctr", "nwt"], "2026-01-09")).toBe("2026-01-07");
		expect(asOfPriceDate(two, ["nwt", "ctr"], "2026-01-06")).toBe("2026-01-05");
		expect(asOfPriceDate(two, ["ctr"], "2026-01-09")).toBe("2026-01-05");
		expect(asOfPriceDate(two, ["nwt"], "2026-01-01")).toBeNull();
		expect(asOfPriceDate(two, [], "2026-01-09")).toBeNull();
	});
});

// AC-F07-22
describe("the price line (BR-F07-28)", () => {
	/** A price for each day that is the day's own number. */
	const daily = handMade([], {
		nwt: Array.from({ length: 28 * 13 }, (_, index) => {
			const month = Math.floor(index / 28);
			const year = 2025 + Math.floor(month / 12);
			const date = `${year}-${String((month % 12) + 1).padStart(2, "0")}-${String((index % 28) + 1).padStart(2, "0")}`;
			return [date, 1_000 + index] as const;
		}),
	});
	const line = (from: string, to: string) => priceLine(daily, "nwt", { from, to });

	test("one price for a day, one a day up to 41 days, then 41", () => {
		expect(line("2025-01-05", "2025-01-05")).toEqual([1_004]);
		expect(line("2025-01-01", "2025-01-28")).toEqual(
			Array.from({ length: 28 }, (_, index) => 1_000 + index),
		);
		expect(line("2025-01-01", "2025-02-09")).toHaveLength(40);
		expect(line("2025-01-01", "2025-02-10")).toHaveLength(41);
		expect(line("2025-01-01", "2025-02-11")).toHaveLength(41);
		expect(line("2025-01-01", "2025-12-31")).toHaveLength(41);
	});

	test("starts and ends on the range's ends", () => {
		const year = line("2025-01-03", "2025-12-20");
		expect(year[0]).toBe(1_002);
		expect(year.at(-1)).toBe(1_000 + 28 * 11 + 19);
	});

	test("spreads the days evenly, half rounded up", () => {
		// 60 days in 40 steps of 1.5: days 0, 2, 3, 5, 6.
		expect(line("2025-01-01", "2025-03-02").slice(0, 5)).toEqual([
			1_000, 1_002, 1_003, 1_005, 1_006,
		]);
	});

	test("of an asset without prices is empty", () => {
		expect(priceLine(daily, "ctr", OCTOBER)).toEqual([]);
	});
});

describe("the same money elsewhere (BR-F07-24)", () => {
	const compared = (
		trades: Parameters<typeof handMade>[0],
		lqf: Parameters<typeof handMade>[1][string],
		range = { from: "2026-01-01", to: "2026-01-04" },
		currency: "USD" | "JPY" = "USD",
	) =>
		portfolioSeries(
			handMade(trades, { nwt: [["2026-01-01", usd(100)]], lqf }, { currency }),
			range,
			"lqf",
		).points.map((point) => point.compareMinor);

	test("buys at each trade's day, and follows that price", () => {
		expect(
			compared(
				[
					["nwt", "2026-01-01", "buy", 1],
					["nwt", "2026-01-03", "buy", 1],
				],
				[
					["2026-01-01", usd(10)],
					["2026-01-03", usd(20)],
					["2026-01-04", usd(40)],
				],
			),
		).toEqual([10_000, 10_000, 30_000, 60_000]);
	});

	// AC-F07-17
	test("a sell takes the units worth its money, and never more than are left", () => {
		const trades = [
			["nwt", "2026-01-01", "buy", 2],
			["nwt", "2026-01-02", "sell", 1],
			["nwt", "2026-01-03", "sell", 1],
		] as const;
		expect(compared(trades, [["2026-01-01", usd(10)]])).toEqual([
			20_000, 10_000, 0, 0,
		]);
		// Half as dear on the 2nd: selling 100.00 takes all 20 units, and the next sell none.
		expect(
			compared(trades, [
				["2026-01-01", usd(10)],
				["2026-01-02", usd(4)],
				["2026-01-04", usd(50)],
			]),
		).toEqual([20_000, 0, 0, 0]);
	});

	test("cuts the units at 8 decimals instead of rounding them up", () => {
		// 100.00 at 60.00 is 1.66666666|67 units. At a million it would show: the next is .67.
		expect(
			compared(
				[["nwt", "2026-01-01", "buy", 1]],
				[
					["2026-01-01", usd(60)],
					["2026-01-02", usd(1_000_000)],
				],
			),
		).toEqual([10_000, 166_666_666, 166_666_666, 166_666_666]);
	});

	test("counts every trade before the range", () => {
		expect(
			compared([["nwt", "2026-01-01", "buy", 1]], [["2026-01-01", usd(10)]], {
				from: "2026-01-03",
				to: "2026-01-04",
			}),
		).toEqual([10_000, 10_000]);
	});

	test("without a price yet, buys nothing", () => {
		expect(
			compared([["nwt", "2026-01-01", "buy", 1]], [["2026-01-02", usd(10)]]),
		).toEqual([0, 0, 0, 0]);
	});

	test("works in a currency without decimals", () => {
		expect(
			compared(
				[["nwt", "2026-01-01", "buy", 1]],
				[
					["2026-01-01", usd(10)],
					["2026-01-02", usd(11)],
				],
				undefined,
				"JPY",
			),
		).toEqual([15_000, 16_500, 16_500, 16_500]);
	});

	test("is left out when it isn't asked for", () => {
		expect(portfolioSeries(golden(), OCTOBER).points[0]).not.toHaveProperty(
			"compareMinor",
		);
	});
});

// AC-F07-20
describe("buys and sells by month (BR-F07-26)", () => {
	const data = handMade(
		[
			["sgf", "2026-01-05", "buy", 6_250],
			["nwt", "2026-01-20", "buy", 1],
			["nwt", "2026-03-02", "sell", 1],
			["sgf", "2026-03-05", "buy", 1_000],
			["sgf", "2026-03-06", "sell", 1_000],
			["zph", "2026-03-06", "buy", "150000000"],
		],
		{
			sgf: [["2026-01-01", usd(24)]],
			nwt: [["2026-01-01", usd(100)]],
			zph: [["2026-01-01", usd(2)]],
		},
	);

	test("newest first, each month with its totals, without the empty ones", () => {
		expect(
			tradeMonths(data, "2026-12-31").map(({ trades, ...totals }) => ({
				...totals,
				trades: trades.map((trade) => [
					trade.assetKey,
					trade.side,
					trade.quantity,
					trade.flowMinor,
					trade.monthly,
				]),
			})),
		).toEqual([
			{
				month: "2026-03",
				boughtMinor: 2_700,
				boughtWithoutMonthlyMinor: 300,
				soldMinor: 12_400,
				trades: [
					["sgf", "sell", "1", 2_400, false],
					["zph", "buy", "1.5", 300, false],
					["sgf", "buy", "1", 2_400, true],
					["nwt", "sell", "1", 10_000, false],
				],
			},
			{
				month: "2026-01",
				boughtMinor: 25_000,
				boughtWithoutMonthlyMinor: 10_000,
				soldMinor: 0,
				trades: [
					["nwt", "buy", "1", 10_000, false],
					["sgf", "buy", "6.25", 15_000, true],
				],
			},
		]);
	});

	test("end with the last day, that day included", () => {
		const until = (to: string) =>
			tradeMonths(data, to).flatMap((month) => month.trades).length;
		expect(until("2026-01-04")).toBe(0);
		expect(until("2026-01-05")).toBe(1);
		expect(until("2026-03-05")).toBe(4);
	});

	test("two months of the same name in two years stay apart", () => {
		const years = handMade(
			[
				["nwt", "2025-01-31", "buy", 1],
				["nwt", "2026-01-01", "buy", 1],
			],
			{ nwt: [["2025-01-01", usd(1)]] },
		);
		expect(tradeMonths(years, "2026-12-31").map((each) => each.month)).toEqual([
			"2026-01",
			"2025-01",
		]);
	});
});

// AC-F07-21
describe("one holding (BR-F07-27)", () => {
	const data = golden();

	test("has a price for every day from its first trade, whatever the range starts with", () => {
		const own = assetFigures(data, "golden-mix", OCTOBER)!;
		expect(own.asset).toEqual(GOLDEN_MIX);
		expect(own.changeMinor).toBe(-12_000);
		expect(own.holding).toEqual(holdingsAt(data, "2026-10-31")[0]);
		expect(own.prices).toHaveLength(32);
		expect(own.prices[0]).toEqual({ date: "2026-09-30", priceMinor: 10_000 });
		expect(own.prices[15]).toEqual({ date: "2026-10-15", priceMinor: 11_000 });
		expect(own.prices.at(-1)).toEqual({ date: "2026-10-31", priceMinor: 9_900 });
		expect(own.trades.map((trade) => trade.date)).toEqual([
			"2026-10-15",
			"2026-09-30",
		]);
	});

	test("on the day of the first trade has one price", () => {
		const day = { from: "2026-09-30", to: "2026-09-30" };
		expect(assetFigures(data, "golden-mix", day)!.prices).toHaveLength(1);
	});

	test("before its first trade holds nothing, but is still its asset", () => {
		expect(
			assetFigures(data, "golden-mix", {
				from: "2026-09-01",
				to: "2026-09-29",
			}),
		).toEqual({
			from: "2026-09-01",
			to: "2026-09-29",
			asset: GOLDEN_MIX,
			holding: null,
			changeMinor: 0,
			prices: [],
			trades: [],
		});
	});

	test("never traded is none, known asset or not", () => {
		expect(assetFigures(data, "nwt", OCTOBER)).toBeNull();
		expect(assetFigures(data, "nothing", OCTOBER)).toBeNull();
	});

	test("shares are of the whole portfolio", () => {
		const two = handMade(
			[
				["nwt", "2026-01-01", "buy", 1],
				["ctr", "2026-01-01", "buy", 3],
			],
			{ nwt: [["2026-01-01", usd(10)]], ctr: [["2026-01-01", usd(10)]] },
		);
		expect(assetFigures(two, "nwt", OCTOBER)!.holding!.shareTenths).toBe(250);
	});
});

describe("small pieces", () => {
	test("tenths of a percent round half away from zero, and have no answer for nothing", () => {
		expect(tenthsOf(big(1), big(3))).toBe(333);
		expect(tenthsOf(big(-1), big(2_000))).toBe(-1);
		expect(tenthsOf(big(-1), big(2_001))).toBe(0);
		expect(tenthsOf(big(5), big(0))).toBeNull();
	});

	test("a figure past what JSON can carry fails instead of changing", () => {
		expect(toNumber(big(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
		expect(() => toNumber(big(Number.MAX_SAFE_INTEGER) + big(1))).toThrow(
			new RangeError("A figure is too large to send exactly."),
		);
	});

	test("names come once each, by key", () => {
		expect(
			namesOf(golden(), ["nwt", "golden-mix", "nwt", "auc"]).map(
				(each) => each.key,
			),
		).toEqual(["auc", "golden-mix", "nwt"]);
	});

	test("the assets traded by a day include that day's", () => {
		const data = handMade(
			[
				["nwt", "2026-01-01", "buy", 1],
				["ctr", "2026-01-03", "buy", 1],
			],
			{},
		);
		expect([...tradedBy(data, "2026-01-02")]).toEqual(["nwt"]);
		expect([...tradedBy(data, "2026-01-03")]).toEqual(["nwt", "ctr"]);
	});
});
