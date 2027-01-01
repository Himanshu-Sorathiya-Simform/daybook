import { randomUUID } from "node:crypto";
import { type Client, Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { QUANTITY_SCALES } from "@/lib/investments/assets";
import { GOLDEN_NOW } from "../../../../seed/golden";
import { parseServerEnv } from "../../env";
import { CATALOG } from "../../investments/catalog";
import {
	failure,
	indexesOf,
	openRuntime,
	type Row,
	rolledBack,
} from "./constraints";
import { connectOwner } from "./owner";
import { createUser } from "./private-rows";

/** The tables of F07 section 3. Assets and prices are written as the system role, the only one
 * that may, and trades as the runtime role with the user context set. Each test rolls back. */

let owner: Client;
let runtime: Pool;
let system: Pool;
let user: string;

beforeAll(async () => {
	owner = await connectOwner();
	runtime = openRuntime();
	system = new Pool({
		connectionString: parseServerEnv(process.env).DATABASE_URL_SYSTEM,
		max: 2,
	});
	user = await createUser(owner, "investments");
});

afterAll(async () => {
	await owner?.query(`DELETE FROM auth."user" WHERE id = $1`, [user]);
	await Promise.all([owner?.end(), runtime?.end(), system?.end()]);
});

const CHECK = "23514";
const UNIQUE = "23505";
const FOREIGN_KEY = "23503";
const NOT_NULL = "23502";
const BAD_DATE = "22008";

type Table = "assets" | "asset_prices" | "investment_trades";

function insert(client: Client | PoolClient, table: Table, row: Row) {
	const columns = Object.keys(row);
	return client.query(
		`INSERT INTO app.${table} (${columns.join(", ")})
		 VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})`,
		Object.values(row),
	);
}

const asUser = <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> =>
	rolledBack(runtime, user, fn);
const asSystem = <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> =>
	rolledBack(system, "", fn);

/** The golden fixture asset (BR-F07-17) under a key of its own, so files running beside this
 * one never wait for it. */
const asset = (changes: Row = {}): Row => ({
	key: `golden-${randomUUID()}`,
	symbol: "MIX",
	name: "Mock Index ETF (golden)",
	type: "etf",
	quantity_scale: 0,
	origin_price: 120481928,
	fixture: true,
	...changes,
});

/** The first golden trade's shape: 10 units on 30 September, of a catalog asset. */
const trade = (changes: Row = {}): Row => ({
	id: randomUUID(),
	user_id: user,
	created_at: GOLDEN_NOW,
	updated_at: GOLDEN_NOW,
	asset_key: "mix",
	trade_date: "2026-09-30",
	side: "buy",
	quantity: "10",
	...changes,
});

const assetRefusal = (changes: Row) =>
	asSystem((client) => failure(insert(client, "assets", asset(changes))));

const priceRefusal = (changes: Row) =>
	asSystem(async (client) => {
		const parent = asset();
		await insert(client, "assets", parent);
		return failure(
			insert(client, "asset_prices", {
				asset_key: parent["key"]!,
				date: "2026-09-30",
				base_price: 120481928,
				...changes,
			}),
		);
	});

const tradeRefusal = (changes: Row) =>
	asUser((client) => failure(insert(client, "investment_trades", trade(changes))));

describe("the asset catalog (D-106, D-272)", () => {
	test("the database holds the code's 24 assets, value for value", async () => {
		const stored = await owner.query(
			`SELECT key, symbol, name, type, quantity_scale, origin_price, position
			 FROM app.assets WHERE NOT fixture`,
		);
		const byKey = (a: { key: string }, b: { key: string }) =>
			a.key < b.key ? -1 : 1;
		expect(stored.rows.sort(byKey)).toEqual(
			CATALOG.map((each) => ({
				key: each.key,
				symbol: each.symbol,
				name: each.name,
				type: each.type,
				quantity_scale: QUANTITY_SCALES[each.type],
				origin_price: String(each.originPrice),
				position: each.position,
			})).sort(byKey),
		);
	});
});

describe("an asset", () => {
	test("the golden fixture goes in: its symbol is a catalog one's, and it has no position", async () => {
		expect(await assetRefusal({})).toBeNull();
	});

	test("two fixtures of one type do not collide: neither has a position", async () => {
		const refused = await asSystem(async (client) => {
			await insert(client, "assets", asset());
			return failure(insert(client, "assets", asset()));
		});
		expect(refused).toBeNull();
	});

	test("a repeated key is refused", async () => {
		expect(await assetRefusal({ key: "nwt" })).toEqual({
			code: UNIQUE,
			constraint: "assets_pkey",
		});
	});

	test("two catalog assets of one type can't share a place", async () => {
		expect(await assetRefusal({ fixture: false, position: 1 })).toEqual({
			code: UNIQUE,
			constraint: "assets_type_position_key",
		});
	});

	test.each([
		"key",
		"symbol",
		"name",
		"type",
		"quantity_scale",
		"origin_price",
		"fixture",
	])("may not miss %s", async (column) => {
		expect((await assetRefusal({ [column]: null }))?.code).toBe(NOT_NULL);
	});

	test.each(["", "NWT", "golden_mix", "golden mix", "-mix", "mix-", "a--b"])(
		"refuses the key %j",
		async (key) => {
			expect(await assetRefusal({ key })).toEqual({
				code: CHECK,
				constraint: "assets_key_format",
			});
		},
	);

	test.each(["", "mix", "MI X", "MIX!", "ABCDEFGHIJK"])(
		"refuses the symbol %j",
		async (symbol) => {
			expect(await assetRefusal({ symbol })).toEqual({
				code: CHECK,
				constraint: "assets_symbol_format",
			});
		},
	);

	test("takes a symbol of 1 and of 10 characters", async () => {
		expect(await assetRefusal({ symbol: "A" })).toBeNull();
		expect(await assetRefusal({ symbol: "ABCDEFGHI5" })).toBeNull();
	});

	test("takes a name of 60 characters, and refuses 61 and none", async () => {
		const refused = { code: CHECK, constraint: "assets_name_length" };
		expect(await assetRefusal({ name: "n".repeat(60) })).toBeNull();
		expect(await assetRefusal({ name: "n".repeat(61) })).toEqual(refused);
		expect(await assetRefusal({ name: "" })).toEqual(refused);
	});

	test.each([
		["stock", 0],
		["etf", 0],
		["mutual_fund", 3],
		["crypto", 8],
	])("a %s is held to %i places", async (type, quantity_scale) => {
		expect(await assetRefusal({ type, quantity_scale })).toBeNull();
	});

	test.each<[string, number]>([
		["stock", 1],
		["etf", 8],
		["mutual_fund", 0],
		["mutual_fund", 8],
		["crypto", 3],
		["crypto", 9],
		["stock", -1],
		["bond", 0],
		["Stock", 0],
		["", 0],
	])("refuses the type %j with %i places", async (type, quantity_scale) => {
		expect(await assetRefusal({ type, quantity_scale })).toEqual({
			code: CHECK,
			constraint: "assets_type_scale",
		});
	});

	test("its origin price is at least the floor of 100 (BR-F07-01)", async () => {
		const refused = { code: CHECK, constraint: "assets_origin_price_floor" };
		expect(await assetRefusal({ origin_price: 100 })).toBeNull();
		for (const origin_price of [99, 0, -100])
			expect(await assetRefusal({ origin_price })).toEqual(refused);
	});

	test.each<[string, Row]>([
		["a fixture with a place", { fixture: true, position: 1 }],
		["a catalog asset without one", { fixture: false, position: null }],
		["place 0", { fixture: false, position: 0 }],
		["place 7", { fixture: false, position: 7 }],
	])("refuses %s", async (_label, changes) => {
		expect(await assetRefusal(changes)).toEqual({
			code: CHECK,
			constraint: "assets_position_range",
		});
	});

	test("can't go while it has a price or a trade", async () => {
		const withPrice = await asSystem(async (client) => {
			const parent = asset();
			await insert(client, "assets", parent);
			await insert(client, "asset_prices", {
				asset_key: parent["key"]!,
				date: "2026-09-30",
				base_price: 100,
			});
			return failure(
				client.query("DELETE FROM app.assets WHERE key = $1", [
					parent["key"],
				]),
			);
		});
		expect(withPrice).toEqual({
			code: FOREIGN_KEY,
			constraint: "asset_prices_asset_key_assets_key_fk",
		});
		const withTrade = await asSystem(async (client) => {
			const parent = asset();
			await insert(client, "assets", parent);
			await insert(
				client,
				"investment_trades",
				trade({ asset_key: parent["key"]! }),
			);
			return failure(
				client.query("DELETE FROM app.assets WHERE key = $1", [
					parent["key"],
				]),
			);
		});
		expect(withTrade).toEqual({
			code: FOREIGN_KEY,
			constraint: "investment_trades_asset_key_assets_key_fk",
		});
	});
});

describe("a price (BR-F07-01)", () => {
	test("goes in, on the first day too, and reads back exactly", async () => {
		expect(await priceRefusal({ date: "2020-01-01" })).toBeNull();
		const read = await asSystem(async (client) => {
			const parent = asset();
			await insert(client, "assets", parent);
			// Past what a JavaScript number holds exactly.
			await insert(client, "asset_prices", {
				asset_key: parent["key"]!,
				date: "2026-10-15",
				base_price: "9007199254740993",
			});
			return client.query(
				"SELECT date::text, base_price FROM app.asset_prices WHERE asset_key = $1",
				[parent["key"]],
			);
		});
		expect(read.rows).toEqual([
			{ date: "2026-10-15", base_price: "9007199254740993" },
		]);
	});

	test.each(["asset_key", "date", "base_price"])(
		"may not miss %s",
		async (column) => {
			expect((await priceRefusal({ [column]: null }))?.code).toBe(NOT_NULL);
		},
	);

	test("is refused before the first day, and on a day that does not exist", async () => {
		expect(await priceRefusal({ date: "2019-12-31" })).toEqual({
			code: CHECK,
			constraint: "asset_prices_date_from_origin",
		});
		expect((await priceRefusal({ date: "2026-02-29" }))?.code).toBe(BAD_DATE);
	});

	test("is at least the floor of 100", async () => {
		const refused = { code: CHECK, constraint: "asset_prices_base_price_floor" };
		expect(await priceRefusal({ base_price: 100 })).toBeNull();
		for (const base_price of [99, 0, -1])
			expect(await priceRefusal({ base_price })).toEqual(refused);
	});

	test("needs an asset that exists", async () => {
		expect(await priceRefusal({ asset_key: "nope" })).toEqual({
			code: FOREIGN_KEY,
			constraint: "asset_prices_asset_key_assets_key_fk",
		});
	});

	// BR-F07-02: a repeated or concurrent catch-up changes nothing.
	test("an asset has one price a day: a second is refused, or skipped on conflict", async () => {
		const [refused, skipped, kept] = await asSystem(async (client) => {
			const key = asset()["key"]!;
			await insert(client, "assets", asset({ key }));
			await insert(client, "asset_prices", {
				asset_key: key,
				date: "2026-09-30",
				base_price: 120481928,
			});
			const again = await client.query(
				`INSERT INTO app.asset_prices (asset_key, date, base_price)
				 VALUES ($1, '2026-09-30', 500) ON CONFLICT (asset_key, date) DO NOTHING`,
				[key],
			);
			const rows = await client.query(
				"SELECT base_price FROM app.asset_prices WHERE asset_key = $1",
				[key],
			);
			return [
				await failure(
					insert(client, "asset_prices", {
						asset_key: key,
						date: "2026-09-30",
						base_price: 500,
					}),
				),
				again.rowCount,
				rows.rows,
			];
		});
		expect(refused).toEqual({
			code: UNIQUE,
			constraint: "asset_prices_pkey",
		});
		expect(skipped).toBe(0);
		expect(kept).toEqual([{ base_price: "120481928" }]);
	});

	test("the key serves an asset's latest price on or before a day", async () => {
		const plan = await asUser(async (client) => {
			await client.query("SET LOCAL enable_seqscan = off");
			return client.query<{ "QUERY PLAN": string }>(
				`EXPLAIN SELECT base_price FROM app.asset_prices
				 WHERE asset_key = $1 AND date <= $2 ORDER BY date DESC LIMIT 1`,
				["nwt", "2026-10-31"],
			);
		});
		const text = plan.rows.map((row) => row["QUERY PLAN"]).join("\n");
		expect(text).toContain("asset_prices_pkey");
		expect(text).toMatch(/Index Cond:[^\n]*asset_key[^\n]*date/);
		expect(text).not.toContain("Sort");
	});
});

describe("a trade (F07 section 3)", () => {
	test("reads back field for field, with every digit of its quantity", async () => {
		const stored = await asUser(async (client) => {
			await insert(
				client,
				"investment_trades",
				trade({ asset_key: "lmc", side: "sell", quantity: "3.64006876" }),
			);
			return client.query(
				`SELECT asset_key, trade_date::text, side, quantity, created_at, updated_at
				 FROM app.investment_trades`,
			);
		});
		expect(stored.rows).toEqual([
			{
				asset_key: "lmc",
				trade_date: "2026-09-30",
				side: "sell",
				quantity: "3.64006876",
				created_at: new Date(GOLDEN_NOW),
				updated_at: new Date(GOLDEN_NOW),
			},
		]);
	});

	test.each([
		"id",
		"user_id",
		"created_at",
		"updated_at",
		"asset_key",
		"trade_date",
		"side",
		"quantity",
	])("may not miss %s", async (column) => {
		// Without a user_id, row-level security refuses the row before the column does.
		expect((await tradeRefusal({ [column]: null }))?.code).toBe(
			column === "user_id" ? "42501" : NOT_NULL,
		);
	});

	// 74 of 1,500 generated portfolios have such a day.
	test("two buys of one asset may share a day", async () => {
		const refused = await asUser(async (client) => {
			await insert(client, "investment_trades", trade());
			return failure(insert(client, "investment_trades", trade()));
		});
		expect(refused).toBeNull();
	});

	test("a repeated id is refused", async () => {
		const first = trade();
		const refused = await asUser(async (client) => {
			await insert(client, "investment_trades", first);
			return failure(insert(client, "investment_trades", first));
		});
		expect(refused).toEqual({
			code: UNIQUE,
			constraint: "investment_trades_pkey",
		});
	});

	test("needs an asset that exists", async () => {
		expect(await tradeRefusal({ asset_key: "nope" })).toEqual({
			code: FOREIGN_KEY,
			constraint: "investment_trades_asset_key_assets_key_fk",
		});
	});

	test("is a buy or a sell", async () => {
		expect(await tradeRefusal({ side: "sell" })).toBeNull();
		for (const side of ["", "BUY", "hold", "dividend"])
			expect(await tradeRefusal({ side })).toEqual({
				code: CHECK,
				constraint: "investment_trades_side_values",
			});
	});

	test("is dated from the first day with prices on", async () => {
		expect(await tradeRefusal({ trade_date: "2020-01-01" })).toBeNull();
		expect(await tradeRefusal({ trade_date: "2019-12-31" })).toEqual({
			code: CHECK,
			constraint: "investment_trades_date_from_origin",
		});
		expect((await tradeRefusal({ trade_date: "2026-02-29" }))?.code).toBe(
			BAD_DATE,
		);
	});

	describe("the quantity (MON-9)", () => {
		test.each(["0.00000001", "1", "267.389", "1000000000000"])(
			"takes %s",
			async (quantity) => {
				expect(await tradeRefusal({ quantity })).toBeNull();
			},
		);

		// Postgres counts NaN and infinity as larger than any number.
		test.each([
			"0",
			"-1",
			"-0.00000001",
			"1000000000000.00000001",
			"NaN",
			"Infinity",
		])("refuses %s", async (quantity) => {
			expect(await tradeRefusal({ quantity })).toEqual({
				code: CHECK,
				constraint: "investment_trades_quantity_range",
			});
		});

		test("refuses a ninth decimal instead of rounding it away", async () => {
			for (const quantity of ["0.000000001", "1.123456789"])
				expect(await tradeRefusal({ quantity })).toEqual({
					code: CHECK,
					constraint: "investment_trades_quantity_scale",
				});
		});
	});

	test("goes with its user", async () => {
		const doomed = await createUser(owner, "investments-doomed");
		await insert(owner, "investment_trades", trade({ user_id: doomed }));
		await owner.query(`DELETE FROM auth."user" WHERE id = $1`, [doomed]);
		const left = await owner.query(
			"SELECT 1 FROM app.investment_trades WHERE user_id = $1",
			[doomed],
		);
		expect(left.rowCount).toBe(0);
	});

	test("the index leads with the user, then the date, and serves the runtime role", async () => {
		const indexes = await indexesOf(owner, "investment_trades");
		expect(Object.keys(indexes)).toEqual([
			"investment_trades_pkey",
			"investment_trades_user_date_idx",
		]);
		expect(indexes["investment_trades_user_date_idx"]).toContain(
			"USING btree (user_id, trade_date)",
		);
		const plan = await asUser(async (client) => {
			await client.query("SET LOCAL enable_seqscan = off");
			return client.query<{ "QUERY PLAN": string }>(
				"EXPLAIN SELECT * FROM app.investment_trades WHERE trade_date <= $1",
				["2026-10-31"],
			);
		});
		expect(plan.rows.map((row) => row["QUERY PLAN"]).join("\n")).toMatch(
			/investment_trades_user_date_idx[\s\S]*Index Cond:[^\n]*user_id[^\n]*trade_date/,
		);
	});
});
