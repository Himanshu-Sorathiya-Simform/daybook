// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";

import { type AssetType, QUANTITY_SCALES } from "@/lib/investments/assets";
import { shiftDays, shiftMonths } from "@/lib/time";
import { CATALOG } from "../catalog";
import { generatePortfolio, type GeneratedTrade, unitsBought } from "../generate";
import { priceOn } from "../prices";

const big = (value: number | string) => BigInt(value);
const assetOf = (key: string) => CATALOG.find((asset) => asset.key === key)!;
const typeOf = (trade: GeneratedTrade) => assetOf(trade.assetKey).type;
const line = (trade: GeneratedTrade) =>
	`${trade.assetKey} ${trade.date} ${trade.side} ${trade.units}`;
const digest = (trades: GeneratedTrade[]) =>
	createHash("sha256")
		.update(trades.map(line).join("\n"))
		.digest("hex")
		.slice(0, 16);

describe("against the design's own generator, which shares no code with this one", () => {
	test("the sample account's 69 trades, in the order they are drawn", () => {
		const lines = generatePortfolio("golden@daybook.test", "2026-09-01").map(
			line,
		);
		expect(lines).toHaveLength(69);
		expect(lines.slice(0, 3)).toEqual([
			"adw 2024-11-27 buy 10",
			"adw 2024-09-09 buy 4",
			"adw 2026-07-13 buy 6",
		]);
		// The crypto's four buys and its sell, the first stock's sell, then the first fund.
		expect(lines.slice(15, 22)).toEqual([
			"lmc 2025-12-13 buy 91181890",
			"lmc 2025-08-15 buy 142247337",
			"lmc 2025-10-02 buy 190971432",
			"lmc 2026-07-22 buy 95609163",
			"lmc 2026-08-11 sell 156002946",
			"adw 2026-08-10 sell 10",
			"lqf 2024-09-05 buy 11635",
		]);
		expect(lines.at(-1)).toBe("scf 2026-08-05 buy 4944");
	});

	test.each([
		["golden@daybook.test", "2026-09-01", 69, "a10fa73afffeb697"],
		[
			"019a0000-0000-7000-8000-000000000001",
			"2026-11-02",
			68,
			"9d74c71d5712da60",
		],
		["stress@daybook.test", "2026-11-05", 67, "5a6db3400b0b799d"],
		[
			"019a0000-0000-7000-8000-000000000002",
			"2026-11-06",
			72,
			"e593eecc66a65365",
		],
		[
			"019a0000-0000-7000-8000-000000000003",
			"2026-08-31",
			71,
			"488e8c8fbf242669",
		],
		[
			"019a0000-0000-7000-8000-000000000004",
			"2028-02-29",
			71,
			"cc68e0a5f74ba3d0",
		],
		[
			"019a0000-0000-7000-8000-000000000005",
			"2027-01-01",
			71,
			"7bbf6d7808e0ef94",
		],
	])("%s from %s: every trade is the same", (seed, day, count, expected) => {
		const trades = generatePortfolio(seed, day);
		expect(trades).toHaveLength(count);
		expect(digest(trades)).toBe(expected);
	});

	// A last buy on the day before onboarding leaves no day to sell on.
	test.each([
		["the stock's", "user-76", ["crypto"], "ea6206b54b834b4a"],
		["the crypto's", "user-213", ["stock"], "151622726a273e7b"],
		["both", "user-13248", [], "4879a9fc4de6ae86"],
	])("%s sell is skipped without a draw", (_label, seed, sold, expected) => {
		const trades = generatePortfolio(seed, "2026-11-02");
		expect(trades.filter((trade) => trade.side === "sell").map(typeOf)).toEqual(
			sold,
		);
		expect(digest(trades)).toBe(expected);
	});

	test.each([
		// Half of the 3 shares held, cut down.
		[
			"a stock can sell a single share",
			"search-561",
			"lwh 2026-07-12 sell 1",
			"a357473f362065dd",
		],
		// The crypto's last buy is on 30 August.
		[
			"a sell can only fall on the last day",
			"search-9",
			"zph 2026-08-31 sell 215090030820",
			"782b8a87ed5444a9",
		],
	])("%s", (_label, seed, sell, expected) => {
		const trades = generatePortfolio(seed, "2026-09-01");
		expect(trades.map(line)).toContain(sell);
		expect(digest(trades)).toBe(expected);
	});
});

// AC-F07-04
describe.each([
	["the 1st", "2026-11-01", 24],
	["the 5th", "2026-11-05", 24],
	["the 6th", "2026-11-06", 25],
	["the last day of a month", "2026-10-31", 25],
	["29 February", "2028-02-29", 25],
	["New Year's Day", "2027-01-01", 24],
])("onboarding on %s", (_label, day, monthlyBuys) => {
	const portfolios = Array.from({ length: 40 }, (_, index) =>
		generatePortfolio(`user-${index}`, day),
	);
	const start = shiftMonths(`${day.slice(0, 7)}-01`, -24);
	const of = (trades: GeneratedTrade[], type: AssetType) =>
		trades.filter((trade) => typeOf(trade) === type);
	const keys = (trades: GeneratedTrade[]) => [
		...new Set(trades.map((trade) => trade.assetKey)),
	];

	test("the same seed gives the same trades, and each seed its own", () => {
		portfolios.forEach((trades, index) =>
			expect(generatePortfolio(`user-${index}`, day)).toEqual(trades),
		);
		expect(new Set(portfolios.map(digest)).size).toBe(40);
	});

	test("every trade is dated from 24 months back to the day before", () => {
		for (const { date } of portfolios.flat())
			expect(date >= start && date < day, date).toBe(true);
	});

	test("it holds 2 stocks, 2 ETFs, 1 crypto and 2 funds, with their number of buys", () => {
		for (const trades of portfolios) {
			const buys = trades.filter((trade) => trade.side === "buy");
			expect(keys(of(buys, "stock"))).toHaveLength(2);
			expect(keys(of(buys, "etf"))).toHaveLength(2);
			expect(keys(of(buys, "crypto"))).toHaveLength(1);
			expect(keys(of(buys, "mutual_fund"))).toHaveLength(2);
			expect(of(buys, "crypto")).toHaveLength(4);
			for (const key of keys([...of(buys, "stock"), ...of(buys, "etf")])) {
				const count = buys.filter((trade) => trade.assetKey === key).length;
				expect(count >= 3 && count <= 5, `${key}: ${count}`).toBe(true);
			}
			expect(trades.length >= 64 && trades.length <= 76).toBe(true);
		}
	});

	test(`each fund is bought on the 5th of ${monthlyBuys} months in a row`, () => {
		const fifths = Array.from(
			{ length: monthlyBuys },
			(_, index) => `${shiftMonths(start, index).slice(0, 7)}-05`,
		);
		for (const trades of portfolios)
			for (const key of keys(of(trades, "mutual_fund")))
				expect(
					trades
						.filter((trade) => trade.assetKey === key)
						.map((trade) => trade.date),
				).toEqual(fifths);
	});

	test("a sell comes after every buy of its asset, and is its share of what is held", () => {
		for (const trades of portfolios)
			for (const sell of trades.filter((trade) => trade.side === "sell")) {
				const buys = trades.filter(
					(trade) =>
						trade.side === "buy" && trade.assetKey === sell.assetKey,
				);
				const held = buys.reduce((sum, { units }) => sum + units, big(0));
				const crypto = typeOf(sell) === "crypto";
				expect(sell.units).toBe(
					crypto ? (held * big(3)) / big(10) : held / big(2),
				);
				expect(sell.units <= held).toBe(true);
				for (const { date } of buys) expect(sell.date > date).toBe(true);
				expect(sell.date >= shiftMonths(day, crypto ? -6 : -9)).toBe(true);
			}
	});

	test("only the crypto and the first stock are ever sold, once each", () => {
		for (const trades of portfolios) {
			const sold = trades
				.filter((trade) => trade.side === "sell")
				.map((trade) => trade.assetKey);
			const first = [of(trades, "crypto")[0]!, of(trades, "stock")[0]!].map(
				(trade) => trade.assetKey,
			);
			expect(first.filter((key) => sold.includes(key))).toEqual(sold);
		}
	});

	test("no quantity is zero, and no buy costs more than its amount", () => {
		for (const { assetKey, date, side, units } of portfolios.flat()) {
			expect(units > big(0)).toBe(true);
			if (side === "sell") continue;
			const asset = assetOf(assetKey);
			const cost =
				Number(units * priceOn(asset, date))
				/ 10 ** (8 + QUANTITY_SCALES[asset.type]);
			const most = { stock: 1500, etf: 1500, crypto: 400, mutual_fund: 150 };
			// One unit is the least, even when it costs more.
			if (units > big(1)) expect(cost).toBeLessThanOrEqual(most[asset.type]);
		}
	});
});

test("over many users every asset is picked, and every number of buys is drawn", () => {
	const counts = new Map<string, number>();
	const sizes = new Set<number>();
	for (let index = 0; index < 80; index++) {
		const buys = generatePortfolio(`user-${index}`, "2026-11-02").filter(
			(trade) => trade.side === "buy",
		);
		for (const key of new Set(buys.map((trade) => trade.assetKey))) {
			counts.set(key, (counts.get(key) ?? 0) + 1);
			if (["stock", "etf"].includes(assetOf(key).type))
				sizes.add(buys.filter((trade) => trade.assetKey === key).length);
		}
	}
	expect([...counts.keys()].sort()).toEqual(
		CATALOG.map((asset) => asset.key).sort(),
	);
	expect([...sizes].sort()).toEqual([3, 4, 5]);
	// The fixture is no asset of the catalog, so no portfolio can hold it (BR-F07-17).
	expect(counts.has("golden-mix")).toBe(false);
});

describe("the units a buy gets", () => {
	const [nwt, zph, sgf] = [assetOf("nwt"), assetOf("zph"), assetOf("sgf")];

	test("are cut down to the asset's smallest part", () => {
		// 182.00 USD a share on the origin date.
		expect(unitsBought(nwt, "2020-01-01", 1_000)).toBe(big(5));
		expect(unitsBought(nwt, "2020-01-01", 910)).toBe(big(5));
		expect(unitsBought(nwt, "2020-01-01", 909)).toBe(big(4));
		// 24.00 USD a unit, in thousandths; 0.08 USD a coin, in 10^-8.
		expect(unitsBought(sgf, "2020-01-01", 150)).toBe(big(6_250));
		expect(unitsBought(sgf, "2020-01-01", 100)).toBe(big(4_166));
		expect(unitsBought(zph, "2020-01-01", 100)).toBe(big("125000000000"));
	});

	test("are never fewer than one", () => {
		expect(unitsBought(nwt, "2020-01-01", 182)).toBe(big(1));
		expect(unitsBought(nwt, "2020-01-01", 181)).toBe(big(1));
	});

	test("use that day's price", () => {
		const day = shiftDays("2020-01-01", 2_000);
		expect(unitsBought(nwt, day, 1_500)).toBe(
			big("150000000000") / priceOn(nwt, day),
		);
	});
});
