import type { PoolClient } from "pg";
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from "vitest";

import { connectOwner } from "../../db/__tests__/owner";
import { runtimePool, systemPool } from "../../db/pools";
import { CATALOG } from "../../investments/catalog";
import { priceOn } from "../../investments/prices";
import {
	catchUpPricesStep,
	DAILY_PASS_STEPS,
	type DailyPassStep,
	resetDailyPassNote,
	runDailyPassIfDue,
} from "../daily-pass";
import { catchUpPrices } from "../prices";

/** Price catch-up (JOB-3, BR-F07-02). The setup has filled the prices up to today. A test that
 * needs fewer removes them inside a transaction that rolls back; the tests of the whole pass
 * remove one day and write it again. */

const TODAY = "2026-11-02";
const NOW = new Date("2026-11-02T06:30:00.000Z");
const FIXTURE = "golden-prices-test";

let owner: Awaited<ReturnType<typeof connectOwner>>;

beforeAll(async () => {
	owner = await connectOwner();
});

afterAll(async () => {
	await owner?.end();
	await Promise.all([systemPool().end(), runtimePool().end()]);
});

/** Runs `fn` as the system role in a transaction that rolls back. */
async function rolledBack<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
	const client = await systemPool().connect();
	try {
		await client.query("BEGIN");
		return await fn(client);
	} finally {
		await client.query("ROLLBACK");
		client.release();
	}
}

const forgetAfter = (client: PoolClient, date: string) =>
	client.query("DELETE FROM app.asset_prices WHERE date > $1", [date]);

type Stored = { asset_key: string; date: string; base_price: string };

const storedAfter = async (client: PoolClient, date: string): Promise<Stored[]> =>
	(
		await client.query<Stored>(
			`SELECT asset_key, date::text, base_price FROM app.asset_prices
			 WHERE date > $1 ORDER BY asset_key COLLATE "C", date`,
			[date],
		)
	).rows;

/** What the pure price function gives for each catalog asset on each of `dates`. */
const expected = (dates: string[]): Stored[] =>
	[...CATALOG]
		.sort((a, b) => (a.key < b.key ? -1 : 1))
		.flatMap((asset) =>
			dates.map((date) => ({
				asset_key: asset.key,
				date,
				base_price: String(priceOn(asset, date)),
			})),
		);

describe("price catch-up", () => {
	// AC-F07-03
	test("the next day adds one price for each catalog asset", async () => {
		const [written, stored] = await rolledBack(async (client) => {
			await forgetAfter(client, "2026-11-01");
			return [
				await catchUpPrices(client, NOW),
				await storedAfter(client, "2026-11-01"),
			] as const;
		});
		expect(written).toBe(24);
		expect(stored).toEqual(expected([TODAY]));
	});

	// AC-F07-03
	test("a second run on the same day writes nothing", async () => {
		const written = await rolledBack(async (client) => {
			await forgetAfter(client, "2026-11-01");
			await catchUpPrices(client, NOW);
			return catchUpPrices(client, new Date("2026-11-02T23:59:59.999Z"));
		});
		expect(written).toBe(0);
	});

	test("days without a request are filled one by one", async () => {
		const [written, stored] = await rolledBack(async (client) => {
			await forgetAfter(client, "2026-10-29");
			return [
				await catchUpPrices(client, NOW),
				await storedAfter(client, "2026-10-29"),
			] as const;
		});
		expect(written).toBe(24 * 4);
		expect(stored).toEqual(
			expected(["2026-10-30", "2026-10-31", "2026-11-01", TODAY]),
		);
	});

	test("the day is UTC's: 23:59 on 1 November writes no price for the 2nd", async () => {
		const [before, after] = await rolledBack(async (client) => {
			await forgetAfter(client, "2026-10-31");
			await catchUpPrices(client, new Date("2026-11-01T23:59:59.999Z"));
			const late = await storedAfter(client, "2026-10-31");
			await catchUpPrices(client, new Date("2026-11-02T00:00:00.000Z"));
			return [late, await storedAfter(client, "2026-10-31")] as const;
		});
		expect(before).toEqual(expected(["2026-11-01"]));
		expect(after).toEqual(expected(["2026-11-01", TODAY]));
	});

	test("an asset that is behind the others catches up alone", async () => {
		const [written, stored] = await rolledBack(async (client) => {
			await forgetAfter(client, TODAY);
			await client.query(
				"DELETE FROM app.asset_prices WHERE asset_key = 'lqf' AND date > '2026-10-31'",
			);
			return [
				await catchUpPrices(client, NOW),
				await storedAfter(client, "2026-10-31"),
			] as const;
		});
		expect(written).toBe(2);
		expect(stored).toEqual(expected(["2026-11-01", TODAY]));
	});

	test("prices ahead of the clock stay, and nothing is written behind them", async () => {
		const written = await rolledBack((client) =>
			catchUpPrices(client, new Date("2026-06-01T10:00:00.000Z")),
		);
		expect(written).toBe(0);
	});

	// AC-F07-03, BR-F07-17
	test("the fixture asset gains no price", async () => {
		const stored = await rolledBack(async (client) => {
			await client.query(
				`INSERT INTO app.assets (key, symbol, name, type, quantity_scale, origin_price, fixture)
				 VALUES ($1, 'MIX', 'Mock Index ETF (golden)', 'etf', 0, 120481928, true)`,
				[FIXTURE],
			);
			await client.query(
				"INSERT INTO app.asset_prices VALUES ($1, '2026-09-30', 120481928)",
				[FIXTURE],
			);
			await forgetAfter(client, "2026-11-01");
			await catchUpPrices(client, NOW);
			return client.query(
				"SELECT date::text FROM app.asset_prices WHERE asset_key = $1",
				[FIXTURE],
			);
		});
		expect(stored.rows).toEqual([{ date: "2026-09-30" }]);
	});

	// BR-F07-02
	test("an empty table is filled from the origin, each statement within the pass's limit", async () => {
		const [written, shape, latest] = await rolledBack(async (client) => {
			await client.query("SET LOCAL statement_timeout = '15s'");
			await client.query("DELETE FROM app.asset_prices");
			const count = await catchUpPrices(client, NOW);
			const { rows } = await client.query(
				`SELECT count(*)::int AS prices, count(DISTINCT asset_key)::int AS assets,
				        count(DISTINCT date)::int AS days, min(date)::text AS first,
				        max(date)::text AS last
				 FROM app.asset_prices`,
			);
			return [
				count,
				rows[0],
				await storedAfter(client, "2026-11-01"),
			] as const;
		});
		expect(written).toBe(24 * 2_498);
		expect(shape).toEqual({
			prices: 24 * 2_498,
			assets: 24,
			days: 2_498,
			first: "2020-01-01",
			last: TODAY,
		});
		expect(latest).toEqual(expected([TODAY]));
	}, 60_000);

	// What the setup stored is what the code gives, over the whole table.
	test("every stored price is the pure function's", async () => {
		const { rows } = await owner.query<Stored>(
			`SELECT asset_key, date::text, base_price FROM app.asset_prices
			 WHERE asset_key = ANY($1) AND date <= $2`,
			[CATALOG.map((asset) => asset.key), TODAY],
		);
		const byKey = new Map(CATALOG.map((asset) => [asset.key, asset]));
		expect(rows).toHaveLength(24 * 2_498);
		expect(
			rows.filter(
				(row) =>
					String(priceOn(byKey.get(row.asset_key)!, row.date))
					!== row.base_price,
			),
		).toEqual([]);
	}, 60_000);

	test("the runtime role may not run it", async () => {
		const client = await runtimePool().connect();
		try {
			await expect(
				catchUpPrices(client, new Date("2099-01-01T00:00:00.000Z")),
			).rejects.toThrow("permission denied for table asset_prices");
		} finally {
			client.release();
		}
	});
});

describe("as a step of the daily pass (BR-P2-27)", () => {
	/** The last stored day, which these tests remove and let the pass write again. */
	let day: string;
	let now: Date;

	beforeEach(async () => {
		const { rows } = await owner.query<{ day: string }>(
			"SELECT max(date)::text AS day FROM app.asset_prices WHERE asset_key = 'nwt'",
		);
		day = rows[0]!.day;
		now = new Date(`${day}T12:00:00.000Z`);
		await owner.query("DELETE FROM app.daily_pass_markers WHERE day = $1", [
			day,
		]);
		await owner.query("DELETE FROM app.asset_prices WHERE date = $1", [day]);
		resetDailyPassNote();
	});

	afterEach(async () => {
		await catchUpPrices(owner, now);
	});

	const stored = async () =>
		(
			await owner.query<Stored>(
				`SELECT asset_key, date::text, base_price FROM app.asset_prices
				 WHERE date = $1 ORDER BY asset_key COLLATE "C"`,
				[day],
			)
		).rows;
	const marked = async () =>
		(
			await owner.query(
				"SELECT 1 FROM app.daily_pass_markers WHERE day = $1",
				[day],
			)
		).rowCount === 1;

	test("it is the pass's first step", () => {
		expect(DAILY_PASS_STEPS[0]).toBe(catchUpPricesStep);
	});

	test("writes the day's prices with its marker, and says that prices changed", async () => {
		expect(await runDailyPassIfDue(now)).toEqual({ pricesUpdated: true });
		expect(await stored()).toEqual(expected([day]));
		expect(await marked()).toBe(true);
	});

	test("says that prices did not change when they were all there", async () => {
		await catchUpPrices(owner, now);
		expect(await runDailyPassIfDue(now)).toEqual({ pricesUpdated: false });
		expect(await marked()).toBe(true);
	});

	test("says that prices changed for a single missing one", async () => {
		await catchUpPrices(owner, now);
		await owner.query(
			"DELETE FROM app.asset_prices WHERE asset_key = 'zph' AND date = $1",
			[day],
		);
		expect(await runDailyPassIfDue(now)).toEqual({ pricesUpdated: true });
		expect(await stored()).toEqual(expected([day]));
	});

	// AC-P2-26, AC-F07-03
	test("two passes at once write each price once, and one of them says so", async () => {
		const results = await Promise.all([
			runDailyPassIfDue(now),
			runDailyPassIfDue(now),
		]);
		expect(results.filter((result) => result.pricesUpdated)).toHaveLength(1);
		expect(await stored()).toEqual(expected([day]));
	});

	// AC-P2-27
	test("a pass that fails after it leaves no price and no marker, and the next one writes both", async () => {
		const fails: DailyPassStep = async () => {
			throw new Error("after the prices");
		};
		DAILY_PASS_STEPS.push(fails);
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			expect(await runDailyPassIfDue(now)).toEqual({ pricesUpdated: false });
			expect(error).toHaveBeenCalledTimes(1);
			expect(await stored()).toEqual([]);
			expect(await marked()).toBe(false);
		} finally {
			error.mockRestore();
			DAILY_PASS_STEPS.splice(DAILY_PASS_STEPS.indexOf(fails), 1);
		}
		const later = new Date(now.getTime() + 60_000);
		expect(await runDailyPassIfDue(later)).toEqual({ pricesUpdated: true });
		expect(await stored()).toEqual(expected([day]));
	});

	// BR-F07-30: the script runs outside the pass.
	test("beside the script's own run each price is written once", async () => {
		const client = await systemPool().connect();
		try {
			const [, result] = await Promise.all([
				catchUpPrices(client, now),
				runDailyPassIfDue(now),
			]);
			expect(typeof result.pricesUpdated).toBe("boolean");
			expect(await stored()).toEqual(expected([day]));
		} finally {
			client.release();
		}
	});
});
