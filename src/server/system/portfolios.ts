import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client, ClientBase, PoolClient } from "pg";
import { todayIn } from "@/lib/time";
import { seedPortfolio } from "../dal/investments/seed";
import { systemPool } from "../db/pools";
import * as schema from "../db/schema";
import { catchUpPrices } from "./prices";

/** `db:seed`'s accounts, which it gives their own portfolio or the fixture (F15, BR-F15-22). */
const SCENARIO_EMAILS = "%@daybook.test";

export type FilledInvestments = { prices: number; portfolios: number };

/** Runs `work` in a transaction of its own on `client`. */
async function inTransaction<T>(
	client: ClientBase,
	work: () => Promise<T>,
): Promise<T> {
	await client.query("BEGIN");
	try {
		const result = await work();
		await client.query("COMMIT");
		return result;
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	}
}

/**
 * Prepares a database whose accounts are older than Investments (BR-F07-30): writes the missing
 * prices, then gives a portfolio to every profile without a trade. It acts across users because
 * those accounts may never sign in again before it runs, and answers how many of each it wrote.
 *
 * Every write is the system role's. That role may not read emails, so `owner` reads them, and
 * writes nothing.
 *
 * The prices are committed first: a request that starts the daily pass meanwhile waits for them,
 * and should not wait for every account's portfolio too. A failure keeps what was committed, and
 * the next run does the rest.
 */
export async function fillInvestments(
	owner: Client,
	now: Date,
): Promise<FilledInvestments> {
	const system = await systemPool().connect();
	try {
		const prices = await inTransaction(system, () => catchUpPrices(system, now));
		const portfolios = await inTransaction(owner, () =>
			inTransaction(system, () => seedMissingPortfolios(owner, system, now)),
		);
		return { prices, portfolios };
	} finally {
		system.release();
	}
}

/**
 * Each portfolio is dated from the day its profile was made, in the profile's time zone, as
 * onboarding would have done.
 *
 * 1. One run at a time: a second waits for the first to commit, then finds nothing to do.
 * 2. The owner's transaction keeps the accounts it read until the portfolios are committed, so
 *    one deleted meanwhile can't fail the run.
 * 3. A sign-up beside it needs no lock: its profile and trades appear together.
 */
async function seedMissingPortfolios(
	owner: Client,
	system: PoolClient,
	now: Date,
): Promise<number> {
	await system.query(
		"SELECT pg_advisory_xact_lock(hashtextextended('db:investments', 0))",
	);
	const accounts = await owner.query<{ id: string }>(
		`SELECT id FROM auth."user" WHERE lower(email) NOT LIKE $1 FOR KEY SHARE`,
		[SCENARIO_EMAILS],
	);
	const { rows } = await system.query<{
		user_id: string;
		timezone: string;
		created_at: Date;
	}>(
		`SELECT user_id, timezone, created_at FROM app.profile
			 WHERE user_id = ANY($1::uuid[])
			   AND NOT EXISTS (
				SELECT 1 FROM app.investment_trades AS trade
				WHERE trade.user_id = profile.user_id
			   )
			 ORDER BY created_at, user_id`,
		[accounts.rows.map((account) => account.id)],
	);
	const tx = drizzle({ client: system, schema });
	for (const row of rows)
		await seedPortfolio(tx, {
			userId: row.user_id,
			seed: row.user_id,
			onboardedOn: todayIn(row.timezone, row.created_at),
			now,
		});
	return rows.length;
}
