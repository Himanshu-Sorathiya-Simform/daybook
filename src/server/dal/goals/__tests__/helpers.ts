import type { Client, PoolClient } from "pg";
import { expect } from "vitest";

import { GOLDEN_GOALS, GOLDEN_NOW } from "../../../../../seed/golden";
import { insertGoals, insertTransactions } from "../../../../../seed/load-golden";
import type { GoalRecord } from "@/lib/goals/model";
import { ApiError } from "../../../api/errors";
import { runtimePool } from "../../../db/pools";
import { transactionIdOf, waitForWaiterOn } from "../../budgets/__tests__/helpers";
import type { ProfiledContext } from "../../context";
import { goldenContext, uuidV7At } from "../../transactions/__tests__/helpers";

/** The golden context with `goals.active.max` resolved to `limit`: 3 on Free, null on Premium. */
export function contextWithLimit(
	userId: string,
	limit: number | null,
): ProfiledContext {
	const ctx = goldenContext(userId);
	return {
		...ctx,
		capabilities: {
			...ctx.capabilities,
			"goals.active.max": { allowed: true, reason: "ok", limit },
		},
	};
}

/** The fields of a Goal that ended at the golden clock. */
export const COMPLETED = {
	state: "completed",
	completedAt: GOLDEN_NOW,
	completedMinor: 3000000,
} as const satisfies Partial<GoalRecord>;
export const ARCHIVED = {
	state: "archived",
	archivedAt: GOLDEN_NOW,
} as const satisfies Partial<GoalRecord>;

/** Adds a Goal for `userId`, committed by the owner: Vacation's fields unless `fields` change
 * them. Returns it. */
export async function addGoal(
	owner: Client,
	userId: string,
	fields: Partial<GoalRecord> = {},
): Promise<GoalRecord> {
	const goal = { ...GOLDEN_GOALS.vacation, id: uuidV7At(GOLDEN_NOW), ...fields };
	await insertGoals(owner, userId, [goal]);
	return goal;
}

/** Adds a contribution (a withdrawal when `amountMinor` is negative) to `goalId` at
 * 12:00 IST on 1 November, or on `on`, committed by the owner. Returns its id. */
export async function addMoney(
	owner: Client,
	userId: string,
	goalId: string,
	amountMinor: number,
	{ demo = false, on = "2026-11-01" }: { demo?: boolean; on?: string } = {},
): Promise<string> {
	const id = uuidV7At(GOLDEN_NOW);
	const at = `${on}T06:30:00.000Z`;
	await insertTransactions(owner, userId, [
		{
			id,
			type: amountMinor < 0 ? "goal_withdrawal" : "goal_contribution",
			amountMinor: Math.abs(amountMinor),
			occurredAt: at,
			occurredOn: on,
			category: null,
			goalId,
			payee: null,
			description: null,
			note: null,
			source: "manual",
			demo: demo as false,
			version: 1,
			createdAt: at,
			updatedAt: at,
		},
	]);
	return id;
}

/** The ApiError a call throws, message included; fails when it does not throw. */
export async function refusalOf(promise: Promise<unknown>) {
	try {
		await promise;
	} catch (error) {
		if (!(error instanceof ApiError)) throw error;
		const { code, message, fields, details } = error;
		return { code, message, fields, details };
	}
	throw new Error("The call was not refused.");
}

/** Holds `goalId`'s lock in a transaction of its own, starts `run`, waits until `run` is blocked
 * on it, lets `write` change things in the holder's transaction, commits, and returns what `run`
 * answered. */
export async function holdingGoal<T>(
	owner: Client,
	userId: string,
	goalId: string,
	write: (holder: PoolClient) => Promise<unknown>,
	run: () => Promise<T>,
): Promise<T> {
	const holder = await runtimePool().connect();
	try {
		await holder.query("BEGIN");
		await holder.query("SELECT set_config('app.user_id', $1, true)", [userId]);
		await holder.query("SELECT id FROM app.goals WHERE id = $1 FOR UPDATE", [
			goalId,
		]);
		const xid = await transactionIdOf(holder as unknown as Client);
		let finished = false;
		const pending = run().finally(() => {
			finished = true;
		});
		// A `run` that fails early is reported by the wait or by the last line, not as unhandled.
		pending.catch(() => {});
		await waitForWaiterOn(owner, xid);
		expect(finished).toBe(false);
		await write(holder);
		await holder.query("COMMIT");
		return await pending;
	} finally {
		await holder.query("ROLLBACK").catch(() => {});
		holder.release();
	}
}

/** Holds `userId`'s limit lock, starts `run`, waits until `waiters` connections are blocked on it,
 * lets it go, and returns what `run` answered. Requests started together have then all passed
 * their first read before any of them writes. */
export async function holdingLimit<T>(
	owner: Client,
	userId: string,
	waiters: number,
	run: () => Promise<T>,
): Promise<T> {
	const key = `${userId}:goals.active.max`;
	const holder = await runtimePool().connect();
	try {
		await holder.query("BEGIN");
		await holder.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
			key,
		]);
		const pending = run();
		pending.catch(() => {});
		let waiting = 0;
		for (let attempt = 0; attempt < 100 && waiting < waiters; attempt++) {
			await new Promise((resolve) => setTimeout(resolve, 100));
			const { rows } = await owner.query<{ waiting: number }>(
				`SELECT count(*)::int AS waiting FROM pg_locks,
				   LATERAL (SELECT hashtextextended($1, 0) AS lock_key) AS k
				 WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1
				   AND classid = ((lock_key >> 32) & 4294967295)::oid
				   AND objid = (lock_key & 4294967295)::oid`,
				[key],
			);
			waiting = rows[0]!.waiting;
		}
		expect(waiting).toBe(waiters);
		await holder.query("COMMIT");
		return await pending;
	} finally {
		await holder.query("ROLLBACK").catch(() => {});
		holder.release();
	}
}
