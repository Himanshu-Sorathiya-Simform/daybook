import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { insertProfile } from "../../../../../seed/load-golden";
import type { CurrencyCode } from "@/lib/currency";
import { type DatesChoice, RANGES } from "@/lib/investments/ranges";
import { shiftDays } from "@/lib/time";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { CATALOG } from "../../../investments/catalog";
import { generated } from "../../../investments/figures/__tests__/portfolios";
import { assetFigures } from "../../../investments/figures/asset";
import { holdingRows } from "../../../investments/figures/positions";
import { portfolioSeries } from "../../../investments/figures/series";
import { portfolioFigures } from "../../../investments/figures/summary";
import { tradeMonths } from "../../../investments/figures/trades";
import { moneyFromUnits } from "../../../investments/money";
import { priceOn } from "../../../investments/prices";
import type { ProfiledContext } from "../../context";
import { asUser, goldenContext } from "../../transactions/__tests__/helpers";
import type { Tx } from "../../with-user";
import {
	investmentAsset,
	investmentHoldings,
	investmentsInMonth,
	investmentSeries,
	investmentSummary,
	investmentTrades,
} from "../read";
import { storedTrades } from "./trades";
import { givePortfolio, goldenPortfolioUser } from "./users";

/** The investment reads through the runtime role and RLS (F07 sections 5 and 11): golden's
 * fixture on 2 November, and the sample account's generated portfolio, whose answers from the
 * stored trades and prices must be those of the pure functions given every price there is. */

const SAMPLE = "golden@daybook.test";
const OCTOBER: DatesChoice = { from: "2026-10-01", to: "2026-10-31" };

let owner: Client;
let golden: string;
let sample: string;
let neighbour: string;
let empty: string;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenPortfolioUser(owner, "inv-golden");
	// A second holder of the same asset: had RLS failed, every golden figure would double.
	neighbour = await goldenPortfolioUser(owner, "inv-neighbour");
	[sample, empty] = [
		await createUser(owner, "inv-sample"),
		await createUser(owner, "inv-empty"),
	];
	users.push(golden, neighbour, sample, empty);
	await insertProfile(owner, sample);
	await insertProfile(owner, empty);
	await givePortfolio(owner, sample, SAMPLE, "2026-09-01");
});

afterAll(() => closeOwner(owner, users));

type Read<T> = (tx: Tx, ctx: ProfiledContext) => Promise<T>;

const on = (
	userId: string,
	{
		today = "2026-11-02",
		currency,
	}: { today?: string; currency?: CurrencyCode } = {},
): ProfiledContext => ({
	...goldenContext(userId, currency ? { currency } : {}),
	today,
});

const as = async <T>(
	userId: string,
	read: Read<T>,
	options?: Parameters<typeof on>[1],
): Promise<T> =>
	(await asUser(userId, (tx) => read(tx, on(userId, options)))).result;

/** The trades without their ids, which each load makes anew. */
const withoutIds = <T>(answer: T): T =>
	JSON.parse(
		JSON.stringify(answer, (key, value) => (key === "id" ? undefined : value)),
	) as T;

describe("golden", () => {
	// AC-F07-01
	test("October's summary", async () => {
		expect(
			await as(golden, (tx, ctx) => investmentSummary(tx, ctx, OCTOBER)),
		).toEqual({
			from: "2026-10-01",
			to: "2026-10-31",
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
			assets: [
				{
					key: "golden-mix",
					symbol: "MIX",
					name: "Mock Index ETF (golden)",
					type: "etf",
				},
			],
			currency: "INR",
			asOfPriceDate: "2026-10-31",
		});
	});

	// AC-F07-01
	test("October's days", async () => {
		const { points, trades, assets } = await as(golden, (tx, ctx) =>
			investmentSeries(tx, ctx, OCTOBER),
		);
		expect(points).toHaveLength(31);
		expect(
			new Set(points.slice(0, 14).map((point) => point.valueMinor)),
		).toEqual(new Set([100_000]));
		expect(
			new Set(points.slice(14, 30).map((point) => point.valueMinor)),
		).toEqual(new Set([220_000]));
		expect(points[30]).toEqual({
			date: "2026-10-31",
			valueMinor: 198_000,
			investedMinor: 210_000,
		});
		expect(trades.map((trade) => trade.date)).toEqual(["2026-10-15"]);
		expect(assets.map((asset) => asset.key)).toEqual(["golden-mix"]);
	});

	// AC-F07-17: from the prices catch-up stored.
	test("the same money in Liquid Fund and in Mock Index ETF, before the range too", async () => {
		const compared = async (compare: "lqf" | "mix") => {
			const answer = await as(golden, (tx, ctx) =>
				investmentSeries(
					tx,
					ctx,
					{ from: "2026-10-31", to: "2026-11-02" },
					compare,
				),
			);
			return [
				answer.points.map((point) => point.compareMinor),
				answer.assets.map((asset) => asset.name),
				answer.asOfPriceDate,
			];
		};
		expect(await compared("lqf")).toEqual([
			[210_914, 211_055, 211_015],
			["Liquid Fund"],
			"2026-11-02",
		]);
		expect(await compared("mix")).toEqual([
			[207_450, 204_356, 204_845],
			["Mock Index ETF"],
			"2026-11-02",
		]);
	});

	// AC-F07-18
	test("since yesterday", async () => {
		const dayChange = async (today: string, choice: DatesChoice) =>
			(
				await as(golden, (tx, ctx) => investmentSummary(tx, ctx, choice), {
					today,
				})
			).dayChangeMinor;
		expect(await dayChange("2026-10-31", { range: "1m" })).toBe(-22_000);
		expect(await dayChange("2026-11-02", { range: "1m" })).toBe(0);
		expect(await dayChange("2026-11-02", OCTOBER)).toBeNull();
	});

	// AC-F07-19
	test("the months to 2 November", async () => {
		const { months } = await as(golden, (tx, ctx) =>
			investmentSeries(tx, ctx, { from: "2026-09-01", to: "2026-11-02" }),
		);
		expect(
			months.map((each) => [
				each.month,
				each.boughtMinor,
				each.changeMinor,
				each.valueMinor,
			]),
		).toEqual([
			["2026-09", 100_000, 0, 100_000],
			["2026-10", 110_000, -12_000, 198_000],
			["2026-11", 0, 0, 198_000],
		]);
	});

	// AC-F07-13
	test("`all` starts on the first trade", async () => {
		expect(
			await as(golden, (tx, ctx) =>
				investmentSummary(tx, ctx, { range: "all" }),
			),
		).toMatchObject({
			from: "2026-09-30",
			to: "2026-11-02",
			changeTenths: null,
			startValueMinor: 0,
		});
	});

	test("a neighbour's trades of the same asset never show", async () => {
		const mine = await as(golden, (tx, ctx) =>
			investmentTrades(tx, ctx, { range: "all" }),
		);
		const theirs = await as(neighbour, (tx, ctx) =>
			investmentTrades(tx, ctx, { range: "all" }),
		);
		const ids = (answer: typeof mine) =>
			answer.months.flatMap((month) => month.trades.map((trade) => trade.id));
		expect(ids(mine)).toHaveLength(2);
		expect(ids(mine).filter((id) => ids(theirs).includes(id))).toEqual([]);
	});
});

describe("a generated portfolio gives what the pure functions give with every price", () => {
	// Ranges that end today and before, start before the first trade, and are one day.
	const CHOICES: DatesChoice[] = [
		...RANGES.map((range) => ({ range })),
		OCTOBER,
		{ from: "2020-01-01", to: "2024-10-15" },
		{ from: "2026-08-11", to: "2026-08-11" },
	];

	test.each(CHOICES)(
		"summary, series, holdings and trades of %j",
		async (choice) => {
			const answers = await as(sample, async (tx, ctx) => ({
				summary: await investmentSummary(tx, ctx, choice),
				series: await investmentSeries(tx, ctx, choice, "lqf"),
				holdings: await investmentHoldings(tx, ctx, choice),
				trades: await investmentTrades(tx, ctx, choice),
			}));
			const data = generated(SAMPLE);
			const { from, to } = answers.summary;
			const range = { from, to };
			expect(answers.summary).toMatchObject(portfolioFigures(data, range));
			expect(withoutIds(answers.series)).toMatchObject(
				withoutIds(portfolioSeries(data, range, "lqf")),
			);
			expect(answers.holdings).toMatchObject({
				...range,
				// The generated prices start in June 2024; the stored ones in 2020.
				items: holdingRows(data, range).map(({ priceLine, ...holding }) => ({
					...holding,
					...(from >= "2024-06-01" ? { priceLine } : {}),
				})),
			});
			expect(withoutIds(answers.trades.months)).toEqual(
				withoutIds(tradeMonths(data, to)),
			);
			for (const answer of Object.values(answers))
				expect(answer).toMatchObject({ currency: "INR", asOfPriceDate: to });
		},
	);

	// AC-F07-21
	test.each(["nwt", "adw", "lmc", "lqf"])("one holding: %s", async (key) => {
		const data = generated(SAMPLE);
		for (const choice of [
			{ range: "1y" },
			{ range: "1m" },
			OCTOBER,
			{ from: "2024-08-01", to: "2026-11-02" },
		] as const) {
			const answer = await as(sample, (tx, ctx) =>
				investmentAsset(tx, ctx, choice, key),
			);
			const { from, to } = answer;
			expect(withoutIds(answer)).toEqual({
				...withoutIds(assetFigures(data, key, { from, to })!),
				currency: "INR",
				asOfPriceDate: to,
			});
			const { items } = await as(sample, (tx, ctx) =>
				investmentHoldings(tx, ctx, choice),
			);
			const { priceLine, ...row } = items.find(
				(item) => item.assetKey === key,
			)!;
			expect(answer.holding).toEqual(row);
			expect(priceLine.length).toBeGreaterThan(1);
			expect(answer.prices[0]!.date).toBe(answer.trades.at(-1)!.date);
			expect(answer.prices.at(-1)!.date).toBe(to);
		}
	});

	// AC-F07-05
	test("the units are the same in every currency, and the money is that currency's", async () => {
		const inUsd = await as(
			sample,
			(tx, ctx) => investmentSummary(tx, ctx, { range: "1y" }),
			{ currency: "USD" },
		);
		expect(inUsd.currency).toBe("USD");
		expect(inUsd).toMatchObject(
			portfolioFigures(generated(SAMPLE, "USD"), {
				from: "2025-11-03",
				to: "2026-11-02",
			}),
		);
		const quantities = async (currency: CurrencyCode) =>
			(
				await as(
					sample,
					(tx, ctx) => investmentHoldings(tx, ctx, { range: "1y" }),
					{ currency },
				)
			).items.map((item) => [item.assetKey, item.quantity]);
		expect(await quantities("USD")).toEqual(await quantities("INR"));
	});

	// AC-F07-09. The endpoint that changes a currency is not built yet.
	test("a currency change leaves every trade as it was, valued in the new one", async () => {
		const before = await storedTrades(owner, sample);
		const setCurrency = (currency: CurrencyCode) =>
			owner.query("UPDATE app.profile SET currency = $2 WHERE user_id = $1", [
				sample,
				currency,
			]);
		await setCurrency("EUR");
		try {
			expect(await storedTrades(owner, sample)).toEqual(before);
			const inEur = await as(
				sample,
				(tx, ctx) => investmentSummary(tx, ctx, { range: "1y" }),
				{ currency: "EUR" },
			);
			expect(inEur.currency).toBe("EUR");
			expect(inEur).toMatchObject(
				portfolioFigures(generated(SAMPLE, "EUR"), {
					from: "2025-11-03",
					to: "2026-11-02",
				}),
			);
		} finally {
			await setCurrency("INR");
		}
	});

	// AC-F07-20
	test("funds' buys are monthly and nothing else is", async () => {
		const { months, assets } = await as(sample, (tx, ctx) =>
			investmentTrades(tx, ctx, { range: "all" }),
		);
		const type = new Map(assets.map((asset) => [asset.key, asset.type]));
		const trades = months.flatMap((month) => month.trades);
		expect(trades).toHaveLength(69);
		for (const trade of trades)
			expect(trade.monthly).toBe(type.get(trade.assetKey) === "mutual_fund");
		expect(
			months.some(
				(month) =>
					month.boughtWithoutMonthlyMinor > 0
					&& month.boughtWithoutMonthlyMinor < month.boughtMinor,
			),
		).toBe(true);
	});
});

describe("small portfolios and early ranges", () => {
	test("one trade is enough for every figure", async () => {
		const single = await createUser(owner, "inv-single");
		users.push(single);
		await insertProfile(owner, single);
		await owner.query(
			`INSERT INTO app.investment_trades
			   (id, user_id, created_at, updated_at, asset_key, trade_date, side, quantity)
			 VALUES (gen_random_uuid(), $1, $2, $2, 'nwt', '2026-10-05', 'buy', 3)`,
			[single, new Date("2026-11-02T06:30:00.000Z")],
		);
		const worth = Number(
			moneyFromUnits(
				BigInt(3),
				0,
				priceOn(
					CATALOG.find((asset) => asset.key === "nwt")!,
					"2026-11-02",
				),
				"INR",
			),
		);
		expect(
			await as(single, (tx, ctx) =>
				investmentSummary(tx, ctx, { range: "1y" }),
			),
		).toMatchObject({ valueMinor: worth, asOfPriceDate: "2026-11-02" });
		const compared = await as(single, (tx, ctx) =>
			investmentSeries(tx, ctx, { range: "1m" }, "mix"),
		);
		expect(compared.assets.map((asset) => asset.key)).toEqual(["mix", "nwt"]);
		expect(compared.points.at(-1)!.compareMinor).toBeGreaterThan(0);
		const { statements, result } = await asUser(single, (tx) =>
			investmentAsset(tx, on(single), { range: "1y" }, "nwt"),
		);
		expect(statements).toBe(2);
		expect(result).toMatchObject({
			holding: { quantity: "3", valueMinor: worth, shareTenths: 1_000 },
			asOfPriceDate: "2026-11-02",
		});
	});

	// Its prices are older than the user's first trade in it.
	test("an asset before its own first trade has no price date", async () => {
		const data = generated(SAMPLE);
		const started = data.trades[0]!.date;
		const late = [...new Set(data.trades.map((trade) => trade.assetKey))]
			.map((key) => data.trades.find((trade) => trade.assetKey === key)!)
			.at(-1)!;
		expect(late.date > started).toBe(true);
		const to = shiftDays(late.date, -1);
		expect(
			await as(sample, (tx, ctx) =>
				investmentAsset(tx, ctx, { from: started, to }, late.assetKey),
			),
		).toMatchObject({
			holding: null,
			changeMinor: 0,
			prices: [],
			trades: [],
			asOfPriceDate: null,
		});
		expect(
			await as(sample, (tx, ctx) =>
				investmentAsset(
					tx,
					ctx,
					{ from: started, to: late.date },
					late.assetKey,
				),
			),
		).toMatchObject({ asOfPriceDate: late.date, trades: [{ date: late.date }] });
	});
});

describe("a portfolio before it began, and none at all", () => {
	test("a range before the first trade has zeros, no price date and the first trade's date", async () => {
		const before: DatesChoice = { from: "2026-01-01", to: "2026-09-29" };
		expect(
			await as(golden, (tx, ctx) => investmentSummary(tx, ctx, before)),
		).toMatchObject({
			valueMinor: 0,
			changeTenths: null,
			twrTenths: null,
			contributions: [],
			assets: [],
			firstTradeDate: "2026-09-30",
			asOfPriceDate: null,
		});
		expect(
			await as(golden, (tx, ctx) => investmentHoldings(tx, ctx, before)),
		).toMatchObject({ items: [], asOfPriceDate: null });
		// AC-F07-21
		expect(
			await as(golden, (tx, ctx) =>
				investmentAsset(tx, ctx, before, "golden-mix"),
			),
		).toMatchObject({
			holding: null,
			changeMinor: 0,
			prices: [],
			trades: [],
			asOfPriceDate: null,
		});
		// Nothing is compared yet, so Compare has no price date either.
		expect(
			await as(golden, (tx, ctx) => investmentSeries(tx, ctx, before, "lqf")),
		).toMatchObject({ asOfPriceDate: null, trades: [] });
	});

	// AC-F07-23, BR-F07-29
	test("an account without trades", async () => {
		const today = { from: "2026-11-02", to: "2026-11-02" };
		const answers = await as(empty, async (tx, ctx) => ({
			summary: await investmentSummary(tx, ctx, { range: "all" }),
			series: await investmentSeries(tx, ctx, { range: "all" }, "mix"),
			holdings: await investmentHoldings(tx, ctx, { range: "1y" }),
			trades: await investmentTrades(tx, ctx, { range: "1y" }),
		}));
		expect(answers.summary).toEqual({
			...today,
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
			dayChangeMinor: 0,
			allocation: [],
			contributions: [],
			firstTradeDate: null,
			assets: [],
			currency: "INR",
			asOfPriceDate: null,
		});
		expect(answers.series).toEqual({
			...today,
			points: [],
			months: [],
			trades: [],
			assets: [],
			currency: "INR",
			asOfPriceDate: null,
		});
		expect(answers.holdings).toEqual({
			from: "2025-11-03",
			to: "2026-11-02",
			items: [],
			currency: "INR",
			asOfPriceDate: null,
		});
		expect(answers.trades).toEqual({
			to: "2026-11-02",
			months: [],
			assets: [],
			currency: "INR",
			asOfPriceDate: null,
		});
		await expect(
			as(empty, (tx, ctx) => investmentAsset(tx, ctx, { range: "1y" }, "nwt")),
		).rejects.toMatchObject({ code: "not_found" });
	});

	// AC-F07-21
	test.each(["nwt", "no-such-asset", "", "GOLDEN-MIX", "'; DROP TABLE x"])(
		"an asset the user never traded, %j, is not found",
		async (key) => {
			await expect(
				as(golden, (tx, ctx) =>
					investmentAsset(tx, ctx, { range: "1y" }, key),
				),
			).rejects.toMatchObject({ code: "not_found" });
		},
	);
});

describe("the dates", () => {
	// AC-F07-12, AC-F07-13
	test("an end after today is today, and a start before 2020 is its first day", async () => {
		expect(
			await as(golden, (tx, ctx) =>
				investmentSummary(tx, ctx, { from: "2019-06-01", to: "2030-01-01" }),
			),
		).toMatchObject({ from: "2020-01-01", to: "2026-11-02" });
	});

	test.each([
		["2026-10-31", "2026-10-30"],
		["2026-11-03", "2026-11-04"],
	])("from %s to %s is no range", async (from, to) => {
		await expect(
			as(golden, (tx, ctx) => investmentSummary(tx, ctx, { from, to })),
		).rejects.toMatchObject({
			code: "bad_request",
			details: { params: ["from"] },
		});
	});

	// BR-F07-03, F07 section 13
	test("before today's price exists the day keeps yesterday's, and says so", async () => {
		const { rows } = await owner.query<{ day: string }>(
			"SELECT max(date)::text AS day FROM app.asset_prices WHERE asset_key = 'nwt'",
		);
		const tomorrow = new Date(`${rows[0]!.day}T00:00:00.000Z`);
		tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
		const today = tomorrow.toISOString().slice(0, 10);
		const answer = await as(
			sample,
			(tx, ctx) => investmentSummary(tx, ctx, { range: "1m" }),
			{ today },
		);
		expect(answer).toMatchObject({
			to: today,
			dayChangeMinor: 0,
			asOfPriceDate: rows[0]!.day,
		});
	});
});

describe("statements (BR-F07-16)", () => {
	const count = async (userId: string, read: Read<unknown>) =>
		(await asUser(userId, (tx) => read(tx, on(userId)))).statements;

	test("each read runs two: the trades, then the prices", async () => {
		const reads: Read<unknown>[] = [
			(tx, ctx) => investmentSummary(tx, ctx, { range: "all" }),
			(tx, ctx) => investmentSeries(tx, ctx, { range: "1y" }, "mix"),
			(tx, ctx) => investmentHoldings(tx, ctx, { range: "1y" }),
			(tx, ctx) => investmentAsset(tx, ctx, { range: "1y" }, "adw"),
			(tx, ctx) => investmentTrades(tx, ctx, { range: "1y" }),
			(tx, ctx) => investmentsInMonth(tx, ctx, "2026-10"),
		];
		for (const read of reads) expect(await count(sample, read)).toBe(2);
	});

	test("and one without a trade", async () => {
		expect(
			await count(empty, (tx, ctx) =>
				investmentSummary(tx, ctx, { range: "1y" }),
			),
		).toBe(1);
	});

	test("one holding loads its own days, and the others' only at trades and the end", async () => {
		const sent: { rows: unknown[] }[] = [];
		await asUser(sample, async (tx) => {
			const spy = Object.create(tx) as Tx;
			spy.execute = (async (query: Parameters<Tx["execute"]>[0]) => {
				const answer = await tx.execute(query);
				sent.push(answer);
				return answer;
			}) as Tx["execute"];
			await investmentAsset(spy, on(sample), { range: "1y" }, "adw");
		});
		const keys = (sent[1]!.rows as { key: string }[]).map((row) => row.key);
		const own = keys.filter((key) => key === "adw").length;
		expect(own).toBeGreaterThan(700);
		// 7 assets' trade days and their last price.
		expect(keys.length - own).toBeLessThanOrEqual(76);
	});
});

describe("the dashboard's month (BR-F08-15)", () => {
	test("golden October, day by day", async () => {
		const answer = await as(golden, (tx, ctx) =>
			investmentsInMonth(tx, ctx, "2026-10"),
		);
		expect(answer).toMatchObject({
			valueMinor: 198_000,
			changeMinor: -12_000,
			twrTenths: -10,
			asOfPriceDate: "2026-10-31",
		});
		expect(answer!.series).toHaveLength(31);
		expect(answer!.series[14]).toEqual({
			date: "2026-10-15",
			valueMinor: 220_000,
		});
	});

	test("the current month ends today", async () => {
		const answer = await as(golden, (tx, ctx) =>
			investmentsInMonth(tx, ctx, "2026-11"),
		);
		expect(answer).toMatchObject({ changeMinor: 0, twrTenths: 0 });
		expect(answer!.series.map((point) => point.date)).toEqual([
			"2026-11-01",
			"2026-11-02",
		]);
	});

	test("a month before the first trade is worth 0, and before 2020 there is none", async () => {
		expect(
			await as(golden, (tx, ctx) => investmentsInMonth(tx, ctx, "2026-08")),
		).toMatchObject({ valueMinor: 0, twrTenths: null, asOfPriceDate: null });
		expect(
			await as(golden, (tx, ctx) => investmentsInMonth(tx, ctx, "2020-01")),
		).toMatchObject({ valueMinor: 0 });
		for (const month of ["2019-12", "2000-01"])
			expect(
				await as(golden, (tx, ctx) => investmentsInMonth(tx, ctx, month)),
			).toBeNull();
	});

	test("is nothing without a trade", async () => {
		expect(
			await as(empty, (tx, ctx) => investmentsInMonth(tx, ctx, "2026-10")),
		).toBeNull();
	});
});
