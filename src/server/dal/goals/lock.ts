import "server-only";
import { sql } from "drizzle-orm";
import { lockedGoalIds } from "@/lib/goals/locks";
import type { CurrencyCode } from "@/lib/currency";
import type { GoalItem } from "@/lib/goals/answers";
import { GOAL_MESSAGES } from "@/lib/goals/messages";
import type { GoalRecord } from "@/lib/goals/model";
import { safeInt } from "../../db/safe-int";
import { ApiError } from "../../api/errors";
import type { ProfiledContext, RequestContext } from "../context";
import { iso } from "../transactions/row";
import { TO_GOALS } from "../transactions/totals";
import type { Tx } from "../with-user";
import { goalLimit } from "./limit";
import { goalProgress } from "./read";

/** A Goal as a write judges it, under its lock. */
export type LockedGoal = Pick<GoalRecord, "id" | "name" | "state" | "demo"> & {
	/** Locked by a lapse of Premium (BR-F06-12). */
	locked: boolean;
	/** Its confirmed Transactions' contributions less withdrawals (TXN-5), without the one
	 * `lockGoals` was told to leave out. */
	progressMinor: number;
};

/** The ids, once each, as one `uuid[]` parameter. */
const idList = (ids: readonly string[]) =>
	sql`${sql.param([...new Set(ids)])}::uuid[]`;

/** Locks the named Goals `FOR UPDATE` in id order (SRV-7), and answers how many the user has. */
async function lockGoalRows(tx: Tx, ids: readonly string[]): Promise<number> {
	const { rows } = await tx.execute(
		sql`SELECT id FROM app.goals WHERE id = ANY(${idList(ids)}) ORDER BY id FOR UPDATE`,
	);
	return rows.length;
}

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
	const named = idList(ids);
	if ((await lockGoalRows(tx, ids)) === 0) return new Map();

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

/** 404 for a Goal the user does not have. */
export const goalNotFound = () =>
	new ApiError("not_found", { message: GOAL_MESSAGES.notFound });

/** Locks the named Goals in id order (SRV-7), then reads every Goal of the user whole, in the
 * page's order. As in `lockGoals`, the read comes after the lock, so it shows what the writers
 * before this one left. Only the named ones are safe to judge. */
export async function lockAndReadGoals(
	tx: Tx,
	ctx: ProfiledContext,
	ids: readonly string[],
): Promise<GoalItem[]> {
	await lockGoalRows(tx, ids);
	return goalProgress(tx, ctx);
}

/** Locks a Goal for a change or a delete, with the others the request touches, and reads them:
 * 404 when the user does not have `id`. One of the others that is missing is left out of `goals`,
 * for the caller to judge. */
export async function lockGoalItem(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	others: readonly string[] = [],
): Promise<{ goal: GoalItem; goals: ReadonlyMap<string, GoalItem> }> {
	const ids = [id, ...others];
	const all = await lockAndReadGoals(tx, ctx, ids);
	const goals = new Map(
		all.filter((goal) => ids.includes(goal.id)).map((goal) => [goal.id, goal]),
	);
	const goal = goals.get(id);
	if (!goal) throw goalNotFound();
	return { goal, goals };
}

/** 409 `version_conflict` with the Goal as it is in `details.current`, unless it is still at
 * `version` (BR-P2-21, D-687). The caller holds its lock. */
export function requireVersion(
	goal: GoalItem,
	version: number,
	currency: CurrencyCode,
): void {
	if (goal.version === version) return;
	throw new ApiError("version_conflict", {
		message: GOAL_MESSAGES.conflict,
		details: { current: { ...goal, currency } },
	});
}
