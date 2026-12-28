import "server-only";
import { sql } from "drizzle-orm";
import { lockedGoalIds } from "@/lib/goals/locks";
import type { GoalRecord } from "@/lib/goals/model";
import { safeInt } from "../../db/safe-int";
import type { RequestContext } from "../context";
import { iso } from "../transactions/row";
import { TO_GOALS } from "../transactions/totals";
import type { Tx } from "../with-user";

/** How many Goals may be active, or `null` for any number (P4): 3 on Free. */
export function goalLimit(ctx: Pick<RequestContext, "capabilities">): number | null {
	return ctx.capabilities["goals.active.max"].limit ?? null;
}

/** A Goal as a write judges it, under its lock. */
export type LockedGoal = Pick<GoalRecord, "id" | "name" | "state" | "demo"> & {
	/** Locked by a lapse of Premium (BR-F06-12). */
	locked: boolean;
	/** Its confirmed Transactions' contributions less withdrawals (TXN-5), without the one
	 * `lockGoals` was told to leave out. */
	progressMinor: number;
};

/**
 * Locks the named Goals `FOR UPDATE` in id order, then reads their state, lock and progress
 * (F06 section 11, BR-F03-14, SRV-7). The caller has taken the profile lock, and takes no Goal
 * lock afterwards. A Goal the user does not have is missing from the answer; RLS hides other
 * users'.
 *
 * The lock and the read are two statements on purpose: a read that locks as it goes shows the
 * Transactions as they were when it started, and misses those a writer committed while this one
 * waited. The second also reads every active Goal, since which of them a lapse locks depends on
 * all of them (BR-F06-12).
 *
 * `without` is a Transaction being edited or deleted. Its amount is left out of the progress, so
 * the caller adds what the row becomes, and a row changed since the caller read it cannot skew
 * the sum.
 */
export async function lockGoals(
	tx: Tx,
	ctx: Pick<RequestContext, "capabilities">,
	ids: readonly string[],
	{ without }: { without?: string } = {},
): Promise<ReadonlyMap<string, LockedGoal>> {
	const named = sql`${sql.param([...new Set(ids)])}::uuid[]`;
	const held = await tx.execute(
		sql`SELECT id FROM app.goals WHERE id = ANY(${named}) ORDER BY id FOR UPDATE`,
	);
	if (held.rows.length === 0) return new Map();

	const others = without === undefined ? sql`true` : sql`id <> ${without}::uuid`;
	const { rows } = await tx.execute<
		Pick<
			GoalRecord,
			"id" | "name" | "state" | "demo" | "keepEditable" | "createdAt"
		> & { progress: string | null }
	>(
		sql`SELECT goal.id, goal.name, goal.state, goal.demo,
			goal.keep_editable AS "keepEditable",
			${sql.raw(iso("goal.created_at"))} AS "createdAt",
			CASE WHEN goal.id = ANY(${named}) THEN
				(SELECT ${TO_GOALS}::text FROM app.transactions
					WHERE goal_id = goal.id AND ${others})
			END AS progress
		FROM app.goals AS goal WHERE goal.id = ANY(${named}) OR goal.state = 'active'`,
	);
	const lockedIds = lockedGoalIds(rows, goalLimit(ctx));
	return new Map(
		rows.flatMap(({ id, name, state, demo, progress }) =>
			progress === null ?
				[]
			:	[
					[
						id,
						{
							id,
							name,
							state,
							demo,
							locked: lockedIds.has(id),
							progressMinor: safeInt(progress),
						},
					] as const,
				],
		),
	);
}
