import "server-only";
import { sql } from "drizzle-orm";
import { firstDayOf, lastDayOf, monthOf, shiftMonth } from "@/lib/budgets/months";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import { compareGoals, goalFigures } from "@/lib/goals/figures";
import { lockedGoalIds, needsChoice } from "@/lib/goals/locks";
import {
	AVERAGE_MONTHS,
	type GoalFigures,
	type GoalRecord,
} from "@/lib/goals/model";
import { goalSummary } from "@/lib/goals/summary";
import type { ProfiledContext, RequestContext } from "../context";
import { rollup } from "../transactions/rollup";
import { iso } from "../transactions/row";
import type { Tx } from "../with-user";
import { goalLimit } from "./limit";
import { goalsSql, readGoals, type ReadGoal } from "./row";

/** When the user last chose their editable Goals, or null (BR-F06-13): one row, their own. */
const CHOSEN_AT = sql.raw(`(SELECT ${iso("goals_chosen_at")} FROM app.profile)`);

/** The lock figures of `/api/me` and of the Goals summary (BR-F06-15). */
export type GoalLocks = Pick<GoalSummary, "lockedCount" | "needsChoice">;

/** The locks a lapse of Premium sets on `goals`, which hold every active one, and whether the
 * banner asks for a choice. `lapseSeenAt` comes with F12's plan record, and is empty without
 * one (BR-F06-15). */
function locksOf(
	ctx: Pick<RequestContext, "capabilities">,
	goals: Parameters<typeof lockedGoalIds>[0],
	goalsChosenAt: string | null,
): { lockedIds: ReadonlySet<string>; locks: GoalLocks } {
	const lockedIds = lockedGoalIds(goals, goalLimit(ctx));
	const lockedCount = lockedIds.size;
	return {
		lockedIds,
		locks: {
			lockedCount,
			needsChoice: needsChoice({
				lockedCount,
				goalsChosenAt,
				// TODO(F12): the plan record's `lapseSeenAt`. Until then, a user who has chosen
				// once is not asked again after a second lapse of Premium.
				lapseSeenAt: null,
			}),
		},
	};
}

/** `/api/me`'s Goals lock (BR-F06-15), in one statement; `null` before onboarding, with none. */
export async function goalLocks(
	tx: Tx,
	ctx: RequestContext,
): Promise<GoalLocks | null> {
	if (!ctx.profile) return null;
	type Active = Parameters<typeof lockedGoalIds>[0][number];
	const { rows } = await tx.execute<{ goals: Active[]; chosenAt: string | null }>(
		sql`SELECT ${CHOSEN_AT} AS "chosenAt",
			(SELECT coalesce(json_agg(json_build_object('id', id, 'state', state,
				'createdAt', ${sql.raw(iso("created_at"))}, 'keepEditable', keep_editable)),
				'[]'::json)
			FROM app.goals WHERE state = 'active') AS goals`,
	);
	// A SELECT without FROM always answers one row.
	const [row] = rows as [{ goals: Active[]; chosenAt: string | null }];
	return locksOf(ctx, row.goals, row.chosenAt).locks;
}

/** A Goal as it stood at the end of a past day (F11): what its Transactions up to then add up
 * to, with none of the figures about the current month. Its stored fields and lock are today's. */
export type GoalAsOf = GoalRecord
	& Pick<GoalFigures, "progressMinor" | "percentTenths" | "remainingMinor">
	& Pick<GoalItem, "locked" | "lastAddedOn" | "transactionCount">;

/** Every Goal and the locks, in one statement. `through` stops the money at that day. */
async function readAll(tx: Tx, ctx: ProfiledContext, through?: string) {
	const { rows } = await tx.execute<{ goals: unknown; chosenAt: string | null }>(
		sql`SELECT ${CHOSEN_AT} AS "chosenAt",
			${goalsSql(monthOf(through ?? ctx.today), through)} AS goals`,
	);
	const [row] = rows as [{ goals: unknown; chosenAt: string | null }];
	const reads = readGoals(row.goals);
	const records = reads.map(({ goal }) => goal);
	return { reads, ...locksOf(ctx, records, row.chosenAt) };
}

/** The Goals as items, in the page's order (BR-F06-35). `today` is the day they are judged on. */
function itemsOf(
	ctx: ProfiledContext,
	reads: readonly ReadGoal[],
	lockedIds: ReadonlySet<string>,
	today: string,
): GoalItem[] {
	const clock = { today, timezone: ctx.profile.timezone };
	return reads
		.map(({ goal, money, lastAddedOn, transactionCount }) => ({
			...goal,
			...goalFigures(goal, money, clock),
			locked: lockedIds.has(goal.id),
			lastAddedOn,
			transactionCount,
		}))
		.sort(compareGoals);
}

/**
 * Every Goal in BR-F06-35's order with its derived values and lock, in one statement (F06
 * section 11). F08's Goals widget uses it as it is. With `asOf`, for F11's reports, the money is
 * what was in each Goal at the end of that day, and the order judges target dates on it.
 */
export async function goalProgress(
	tx: Tx,
	ctx: ProfiledContext,
): Promise<GoalItem[]>;
export async function goalProgress(
	tx: Tx,
	ctx: ProfiledContext,
	options: { asOf: string },
): Promise<GoalAsOf[]>;
export async function goalProgress(
	tx: Tx,
	ctx: ProfiledContext,
	{ asOf }: { asOf?: string } = {},
): Promise<GoalItem[] | GoalAsOf[]> {
	const { reads, lockedIds } = await readAll(tx, ctx, asOf);
	const items = itemsOf(ctx, reads, lockedIds, asOf ?? ctx.today);
	if (asOf === undefined) return items;
	const records = new Map(reads.map(({ goal }) => [goal.id, goal]));
	return items.map((item) => ({
		...(records.get(item.id) as GoalRecord),
		progressMinor: item.progressMinor,
		percentTenths: item.percentTenths,
		remainingMinor: item.remainingMinor,
		locked: item.locked,
		lastAddedOn: item.lastAddedOn,
		transactionCount: item.transactionCount,
	}));
}

/** The named Goals of the user as the API's items, in the page's order. RLS hides other users'
 * Goals. It reads every Goal, since which of them a lapse locks depends on all of them
 * (BR-F06-12). */
export async function getGoalItems(
	tx: Tx,
	ctx: ProfiledContext,
	ids: readonly string[],
): Promise<GoalItem[]> {
	const goals = await goalProgress(tx, ctx);
	return goals.filter((goal) => ids.includes(goal.id));
}

/** One of the user's Goals as the API's item, or `null`. */
export async function getGoalItem(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
): Promise<GoalItem | null> {
	const [goal] = await getGoalItems(tx, ctx, [id]);
	return goal ?? null;
}

/** `GET /api/goals` (F06 section 11): every Goal whole, in the page's order, and the summary
 * (BR-F06-36), in 2 statements whatever the number of Goals (AC-F06-27). */
export async function listGoals(tx: Tx, ctx: ProfiledContext): Promise<GoalList> {
	const { reads, lockedIds, locks } = await readAll(tx, ctx);
	const month = monthOf(ctx.today);
	const recent = {
		from: firstDayOf(shiftMonth(month, -AVERAGE_MONTHS)),
		to: lastDayOf(month),
	};
	const [total, bounds, months] = await rollup(tx, ctx, [
		{ filter: {}, by: "total" },
		{ filter: {}, by: "bounds" },
		{ filter: recent, by: "month" },
	] as const);
	return {
		items: itemsOf(ctx, reads, lockedIds, ctx.today),
		summary: goalSummary({
			today: ctx.today,
			locks: {
				activeCount: reads.filter(({ goal }) => goal.state === "active")
					.length,
				limit: goalLimit(ctx),
				...locks,
			},
			total,
			firstOn: bounds?.firstOn ?? null,
			months,
		}),
		currency: ctx.profile.currency,
	};
}
