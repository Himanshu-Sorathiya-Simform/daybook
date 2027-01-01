import { Client } from "pg";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";

import { insertProfile } from "../../../seed/load-golden";
import {
	generatedTrades,
	storedTrades,
} from "../../../src/server/dal/investments/__tests__/trades";
import { goldenContext } from "../../../src/server/dal/transactions/__tests__/helpers";
import { createProfile } from "../../../src/server/dal/profile/create";
import { withUser } from "../../../src/server/dal/with-user";
import { closeOwner, connectOwner } from "../../../src/server/db/__tests__/owner";
import { createUser } from "../../../src/server/db/__tests__/private-rows";
import { systemPool } from "../../../src/server/db/pools";
import { fillInvestments } from "../../../src/server/system/portfolios";

/** `pnpm db:investments` (BR-F07-30). It looks at every user of the database, so it runs apart
 * from the other files, and each test looks only at its own users. */

const NOW = new Date("2026-11-02T06:30:00.000Z");

let owner: Client;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	// Users that earlier runs left behind get theirs first, so the counts below are the tests' own.
	await fillInvestments(owner, NOW);
	// Stopped runs can leave hundreds of them.
}, 300_000);

afterEach(() => {
	vi.restoreAllMocks();
});

afterAll(async () => {
	await closeOwner(owner, users);
	await systemPool().end();
});

/** A user whose profile was made at `createdAt`, with no trades: one from before F07. */
async function olderUser(
	label: string,
	{
		createdAt = "2026-10-05T10:00:00.000Z",
		timezone = "Asia/Kolkata",
		email,
	}: { createdAt?: string; timezone?: string; email?: string } = {},
): Promise<string> {
	const id = await createUser(owner, label);
	users.push(id);
	await insertProfile(owner, id);
	await owner.query(
		"UPDATE app.profile SET created_at = $2, timezone = $3 WHERE user_id = $1",
		[id, createdAt, timezone],
	);
	if (email)
		await owner.query(`UPDATE auth."user" SET email = $2 WHERE id = $1`, [
			id,
			email,
		]);
	return id;
}

// AC-F07-24, BR-F07-30
test("each older account gets its portfolio, from the day its profile was made in its own zone", async () => {
	const india = await olderUser("fill-india", {
		// 01:30 on the 6th in Kolkata.
		createdAt: "2026-10-05T20:00:00.000Z",
	});
	const america = await olderUser("fill-la", {
		// 22:00 on 31 August in Los Angeles.
		createdAt: "2026-09-01T05:00:00.000Z",
		timezone: "America/Los_Angeles",
	});
	expect(await fillInvestments(owner, NOW)).toEqual({ prices: 0, portfolios: 2 });
	expect(await storedTrades(owner, india)).toEqual(
		generatedTrades(india, "2026-10-06"),
	);
	expect(await storedTrades(owner, america)).toEqual(
		generatedTrades(america, "2026-08-31"),
	);
	const { rows } = await owner.query<{ at: Date }>(
		"SELECT DISTINCT created_at AS at FROM app.investment_trades WHERE user_id = $1",
		[india],
	);
	expect(rows).toEqual([{ at: NOW }]);
});

// AC-F07-24
test("a second run changes nothing", async () => {
	const id = await olderUser("fill-twice");
	await fillInvestments(owner, NOW);
	const before = await storedTrades(owner, id);
	expect(await fillInvestments(owner, NOW)).toEqual({ prices: 0, portfolios: 0 });
	expect(await storedTrades(owner, id)).toEqual(before);
});

// AC-F07-24
test("an account with any trade keeps what it has", async () => {
	const id = await olderUser("fill-has-trade");
	await owner.query(
		`INSERT INTO app.investment_trades
		   (id, user_id, created_at, updated_at, asset_key, trade_date, side, quantity)
		 VALUES (gen_random_uuid(), $1, $2, $2, 'nwt', '2026-09-01', 'buy', 3)`,
		[id, NOW],
	);
	expect((await fillInvestments(owner, NOW)).portfolios).toBe(0);
	expect(await storedTrades(owner, id)).toHaveLength(1);
});

test("the seed script's accounts are left to it, whatever the letters' case; others are not", async () => {
	const stamp = Date.now();
	const stress = await olderUser("fill-stress", {
		email: `stress-${stamp}@daybook.test`,
	});
	const shouted = await olderUser("fill-shouted", {
		email: `Stress-${stamp}@Daybook.TEST`,
	});
	const similar = await olderUser("fill-similar", {
		email: `someone-${stamp}@daybook.test.example`,
	});
	expect((await fillInvestments(owner, NOW)).portfolios).toBe(1);
	expect(await storedTrades(owner, stress)).toEqual([]);
	expect(await storedTrades(owner, shouted)).toEqual([]);
	expect(await storedTrades(owner, similar)).not.toEqual([]);
});

test("a user who never finished onboarding gets nothing", async () => {
	const id = await createUser(owner, "fill-no-profile");
	users.push(id);
	expect((await fillInvestments(owner, NOW)).portfolios).toBe(0);
	expect(await storedTrades(owner, id)).toEqual([]);
});

// AC-F07-24
test("missing prices are written first", async () => {
	const { rows } = await owner.query<{ day: string }>(
		"SELECT max(date)::text AS day FROM app.asset_prices WHERE asset_key = 'nwt'",
	);
	const day = rows[0]!.day;
	await owner.query("DELETE FROM app.asset_prices WHERE date = $1", [day]);
	expect(await fillInvestments(owner, new Date(`${day}T12:00:00.000Z`))).toEqual({
		prices: 24,
		portfolios: 0,
	});
});

test("two runs at the same time give each account one portfolio", async () => {
	const id = await olderUser("fill-two-runs");
	const other = await connectOwner();
	try {
		const results = await Promise.all([
			fillInvestments(owner, NOW),
			fillInvestments(other, NOW),
		]);
		expect(results.map((result) => result.portfolios).sort()).toEqual([0, 1]);
		expect(await storedTrades(owner, id)).toEqual(
			generatedTrades(id, "2026-10-05"),
		);
	} finally {
		await other.end();
	}
});

test("a run waits for the one before it to commit", async () => {
	const id = await olderUser("fill-waits");
	const first = await connectOwner();
	try {
		await first.query("BEGIN");
		await first.query(
			"SELECT pg_advisory_xact_lock(hashtextextended('db:investments', 0))",
		);
		let done = false;
		const run = fillInvestments(owner, NOW).finally(() => {
			done = true;
		});
		const waiting = async () =>
			(
				await first.query(
					"SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted",
				)
			).rowCount === 1;
		while (!done && !(await waiting()));
		expect(done).toBe(false);
		expect(await storedTrades(first, id)).toEqual([]);
		await first.query("COMMIT");
		expect((await run).portfolios).toBe(1);
	} finally {
		await first.end();
	}
});

test("a sign-up beside it gets one portfolio, from onboarding", async () => {
	const older = await olderUser("fill-beside-older");
	const newcomer = await createUser(owner, "fill-beside-new");
	users.push(newcomer);
	const context = { ...goldenContext(newcomer), now: NOW };
	await Promise.all([
		fillInvestments(owner, NOW),
		withUser(context, "write", (tx) =>
			createProfile(tx, context, {
				country: "IN",
				currency: "INR",
				timezone: "Asia/Kolkata",
				weekStart: "monday",
			}),
		),
	]);
	expect(await storedTrades(owner, newcomer)).toEqual(
		generatedTrades(newcomer, "2026-11-02"),
	);
	expect(await storedTrades(owner, older)).toEqual(
		generatedTrades(older, "2026-10-05"),
	);
});

test("an account deleted meanwhile doesn't fail the run", async () => {
	const leaving = await olderUser("fill-leaving");
	const staying = await olderUser("fill-staying");
	const other = await connectOwner();
	try {
		await other.query("BEGIN");
		await other.query(`DELETE FROM auth."user" WHERE id = $1`, [leaving]);
		const run = fillInvestments(owner, NOW);
		// The run waits for the deleted row, or starts after it; it does the same either way.
		await new Promise((resolve) => setTimeout(resolve, 500));
		await other.query("COMMIT");
		expect(await run).toEqual({ prices: 0, portfolios: 1 });
		expect(await storedTrades(owner, staying)).not.toEqual([]);
	} finally {
		await other.end();
	}
});

test("a failure keeps no portfolio but the prices, and the next run does the rest", async () => {
	const first = await olderUser("fill-fails-first", {
		createdAt: "2026-10-01T10:00:00.000Z",
	});
	const second = await olderUser("fill-fails-second");
	const { rows } = await owner.query<{ day: string }>(
		"SELECT max(date)::text AS day FROM app.asset_prices WHERE asset_key = 'nwt'",
	);
	const day = rows[0]!.day;
	const now = new Date(`${day}T12:00:00.000Z`);
	await owner.query("DELETE FROM app.asset_prices WHERE date = $1", [day]);
	const real = Client.prototype.query;
	let writes = 0;
	vi.spyOn(Client.prototype, "query").mockImplementation(function (
		this: Client,
		...args: unknown[]
	) {
		const query = args[0] as string | { text: string };
		const text = typeof query === "string" ? query : query.text;
		if (/insert into .*investment_trades/i.test(text) && (writes += 1) === 2)
			return Promise.reject(new Error("the connection broke"));
		return Reflect.apply(real, this, args) as unknown;
	} as never);
	await expect(fillInvestments(owner, now)).rejects.toMatchObject({
		cause: { message: "the connection broke" },
	});
	vi.restoreAllMocks();
	// The owner's transaction is over too, so it keeps no account from being deleted.
	const open = await owner.query<{ id: string | null }>(
		"SELECT pg_current_xact_id_if_assigned()::text AS id",
	);
	expect(open.rows).toEqual([{ id: null }]);
	expect(await storedTrades(owner, first)).toEqual([]);
	expect(await storedTrades(owner, second)).toEqual([]);
	expect(await fillInvestments(owner, now)).toEqual({ prices: 0, portfolios: 2 });
});

// P2, section 3: the owner is for migrations and bootstrap, so it only reads here.
test("every write is the system role's", async () => {
	const id = await olderUser("fill-roles");
	const real = Client.prototype.query;
	const writers = new Set<string>();
	vi.spyOn(Client.prototype, "query").mockImplementation(function (
		this: Client,
		...args: unknown[]
	) {
		const query = args[0] as string | { text: string };
		if (
			/insert|update|delete/i.test(
				typeof query === "string" ? query : query.text,
			)
		)
			writers.add(this.user ?? "");
		return Reflect.apply(real, this, args) as unknown;
	} as never);
	expect((await fillInvestments(owner, NOW)).portfolios).toBe(1);
	vi.restoreAllMocks();
	expect([...writers]).toHaveLength(1);
	expect([...writers][0]).toContain("daybook_system");
	expect(await storedTrades(owner, id)).not.toEqual([]);
});
