import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { loadGoldenPortfolio } from "../../../../seed/load-golden";
import type {
	AssetAnswer,
	HoldingsAnswer,
	SeriesAnswer,
	SummaryAnswer,
	TradesAnswer,
} from "@/lib/investments/answers";
import { call } from "@/server/api/__tests__/call";
import {
	closeOwner,
	connectOwner,
	dataOf,
	errorOf,
	freezeGoldenClock,
	type GoldenSignedIn,
	routeUsers,
	type SignedIn,
} from "@/server/api/__tests__/endpoint";
import { GET as asset } from "../assets/[key]/route";
import { GET as holdings } from "../holdings/route";
import { GET as series } from "../series/route";
import { GET as summary } from "../summary/route";
import { GET as trades } from "../trades/route";

/** The five investment endpoints (F07 section 11) through the route wrapper, real sessions and
 * the golden clock. The figures are tested on the reads; these show each answer the wrapper
 * gives, and every refusal. */

let owner: Client;
let golden: GoldenSignedIn;
/** Another golden user, who has no portfolio. */
let other: GoldenSignedIn;
let noProfile: SignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	({ golden, other, noProfile } = await routeUsers(owner, users, "inv-route"));
	await loadGoldenPortfolio(owner, golden.userId);
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

type Send = (query: string, cookie?: string | null) => ReturnType<typeof call>;

const get =
	(handler: typeof summary, path: string, params?: Record<string, string>): Send =>
	(query, cookie = golden.cookie) =>
		call(handler, `/api/investments/${path}${query}`, {
			...(cookie === null ? {} : { cookie }),
			...(params ? { params } : {}),
		});

const oneAsset = (key: string) => get(asset, `assets/${key}`, { key });

const ENDPOINTS: [string, Send][] = [
	["summary", get(summary, "summary")],
	["series", get(series, "series")],
	["holdings", get(holdings, "holdings")],
	["assets/[key]", oneAsset("golden-mix")],
	["trades", get(trades, "trades")],
];
const [SUMMARY, SERIES, HOLDINGS, , TRADES] = ENDPOINTS.map(([, send]) => send) as [
	Send,
	Send,
	Send,
	Send,
	Send,
];

describe.each(ENDPOINTS)("GET /api/investments/%s", (_path, send) => {
	test("answers inside the data envelope, with the currency and the price date", async () => {
		const { status, body } = await send("?from=2026-10-01&to=2026-10-31");
		expect(status).toBe(200);
		expect(Object.keys(body as object)).toEqual(["data"]);
		expect(dataOf(body)).toMatchObject({
			to: "2026-10-31",
			currency: "INR",
			asOfPriceDate: "2026-10-31",
		});
	});

	test("without a session is 401, and before onboarding 403", async () => {
		expect((await send("?range=1y", null)).status).toBe(401);
		const { status, body } = await send("?range=1y", noProfile.cookie);
		expect(status).toBe(403);
		expect(errorOf(body).code).toBe("profile_required");
	});

	// AC-F07-13
	test.each([
		["neither form", "", ["range"]],
		["both forms", "?range=1y&from=2026-10-01&to=2026-10-31", ["range"]],
		["an unknown range", "?range=5y", ["range"]],
		["one date", "?from=2026-10-01", ["to"]],
		["a bad date", "?from=2026-10-01&to=2026-02-30", ["to"]],
		["a start after the end", "?from=2026-10-02&to=2026-10-01", ["from"]],
		["a start after today", "?from=2026-11-03&to=2026-12-01", ["from"]],
	])("%s is 400 bad_request", async (_label, query, params) => {
		const { status, body } = await send(query);
		expect(status).toBe(400);
		expect(errorOf(body)).toMatchObject({
			code: "bad_request",
			details: { params },
		});
	});

	test("ignores a parameter it does not know", async () => {
		expect((await send("?range=1y&open=nwt")).status).toBe(200);
	});
});

describe("each answer", () => {
	// AC-F07-13
	test("summary: the resolved dates", async () => {
		const read = async (query: string) =>
			dataOf<SummaryAnswer>((await SUMMARY(query)).body);
		expect(await read("?range=all")).toMatchObject({
			from: "2026-09-30",
			to: "2026-11-02",
			valueMinor: 198_000,
			firstTradeDate: "2026-09-30",
		});
		expect(await read("?from=2019-06-01&to=2026-12-31")).toMatchObject({
			from: "2020-01-01",
			to: "2026-11-02",
		});
		expect(await read("?range=1y")).toMatchObject({ from: "2025-11-03" });
	});

	test("series: a point a day, with the compared asset only when asked", async () => {
		const plain = dataOf<SeriesAnswer>((await SERIES("?range=1m")).body);
		expect(plain.from).toBe("2026-10-03");
		expect(plain.points).toHaveLength(31);
		expect(plain.points[0]).not.toHaveProperty("compareMinor");
		expect(plain.trades).toHaveLength(1);
		const compared = dataOf<SeriesAnswer>(
			(await SERIES("?range=1m&compare=mix")).body,
		);
		expect(compared.points.at(-1)!.compareMinor).toBe(204_845);
		expect(compared.assets.map((each) => each.key)).toEqual([
			"golden-mix",
			"mix",
		]);
	});

	test("series: another compared asset is 400", async () => {
		const { status, body } = await SERIES("?range=1m&compare=nwt");
		expect(status).toBe(400);
		expect(errorOf(body).details).toEqual({ params: ["compare"] });
	});

	// AC-F07-08
	test("holdings: they add up to the summary", async () => {
		const query = "?range=1y";
		const { items } = dataOf<HoldingsAnswer>((await HOLDINGS(query)).body);
		const totals = dataOf<SummaryAnswer>((await SUMMARY(query)).body);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			assetKey: "golden-mix",
			quantity: "20",
			valueMinor: totals.valueMinor,
			costMinor: totals.costMinor,
			gainMinor: totals.gainMinor,
		});
	});

	// AC-F07-21
	test("one asset: its figures, and 404 for one never traded or unknown", async () => {
		const { body } = await oneAsset("golden-mix")("?range=1y");
		const data = dataOf<AssetAnswer>(body);
		expect(data.prices).toHaveLength(34);
		expect(data.holding).toMatchObject({ quantity: "20", shareTenths: 1_000 });
		for (const key of ["nwt", "nothing", "%00"]) {
			const { status, body: refused } = await oneAsset(key)("?range=1y");
			expect(status).toBe(404);
			expect(errorOf(refused).code).toBe("not_found");
		}
	});

	test("one asset: a request without a key is 404", async () => {
		const { status, body } = await get(asset, "assets/")("?range=1y");
		expect(status).toBe(404);
		expect(errorOf(body).code).toBe("not_found");
	});

	test("one asset: the dates are checked before the key", async () => {
		expect((await oneAsset("nothing")("?range=never")).status).toBe(400);
	});

	test("trades: newest first, and only the end counts", async () => {
		const read = async (query: string) =>
			dataOf<TradesAnswer>((await TRADES(query)).body);
		const all = await read("?range=1m");
		expect(all.months.map((month) => month.month)).toEqual([
			"2026-10",
			"2026-09",
		]);
		expect(all).not.toHaveProperty("from");
		expect((await read("?from=2026-10-01&to=2026-10-14")).months).toHaveLength(
			1,
		);
	});

	// AC-F07-23
	test("another user sees nothing of it", async () => {
		const { status, body } = await SUMMARY("?range=all", other.cookie);
		expect(status).toBe(200);
		expect(dataOf<SummaryAnswer>(body)).toMatchObject({
			from: "2026-11-02",
			valueMinor: 0,
			firstTradeDate: null,
			assets: [],
		});
		expect(
			(await oneAsset("golden-mix")("?range=1y", other.cookie)).status,
		).toBe(404);
	});
});
