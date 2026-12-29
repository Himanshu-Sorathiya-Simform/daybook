import "server-only";
import { sql } from "drizzle-orm";
import type { CurrencyCode } from "@/lib/currency";
import type { GoalItem, GoalUndone } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import { lockedGoalIds } from "@/lib/goals/locks";
import { createUndoBlockedMessage, GOAL_MESSAGES as M } from "@/lib/goals/messages";
import {
	type GoalEarlierState,
	type GoalUndoBody,
	goalUndoSchema,
	targetDateMax,
} from "@/lib/goals/schemas";
import type { Transaction } from "@/lib/transactions/model";
import { ApiError, fromZodError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency, requireCurrency } from "../currency";
import { readRow, ROW_JSON, type RowJson } from "../transactions/row";
import type { Tx } from "../with-user";
import { effectOf, readOnlyRefusal } from "./checks";
import { goalLimit, lockGoalLimit, requireFreeSlot } from "./limit";
import { goalNotFound, lockAndReadGoals, requireVersion } from "./lock";
import { getGoalItems } from "./read";

type UndoGoal = NonNullable<GoalUndoBody["goal"]>;
type Previous = UndoGoal["previous"];
type EarlierValues = Exclude<Previous, GoalEarlierState | null>;

const isState = (previous: Previous): previous is GoalEarlierState =>
	previous !== null && "state" in previous;
const isValues = (previous: Previous): previous is EarlierValues =>
	previous !== null && !("state" in previous);

/** 422: a rule of a Goal, or a row Undo does not take, stands in the way (F06 section 8). */
const cannotUndo = (field = "transactions") =>
	new ApiError("validation_failed", { fields: { [field]: M.cannotUndo } });

const idList = (ids: readonly string[]) => sql`${sql.param(ids)}::uuid[]`;

/** The Goals the rows are on, read before any is locked. */
async function goalsOfRows(tx: Tx, ids: readonly string[]): Promise<string[]> {
	if (ids.length === 0) return [];
	const { rows } = await tx.execute<{ goalId: string }>(
		sql`SELECT DISTINCT goal_id AS "goalId" FROM app.transactions
		WHERE id = ANY(${idList(ids)}) AND goal_id IS NOT NULL`,
	);
	return rows.map(({ goalId }) => goalId);
}

/** The rows the user still has, locked in id order. The caller holds their Goals' locks. */
async function lockRows(tx: Tx, ids: readonly string[]): Promise<Transaction[]> {
	if (ids.length === 0) return [];
	const { rows } = await tx.execute<{ row: RowJson }>(
		sql`SELECT ${ROW_JSON} AS row FROM app.transactions
		WHERE id = ANY(${idList(ids)}) ORDER BY id FOR UPDATE`,
	);
	return rows.map(({ row }) => readRow(row));
}

/** The locks taken before any Goal's (SRV-7): the profile's, with the currency when a target is put
 * back, then the limit lock when a Goal becomes active. */
async function lockForUndo(
	tx: Tx,
	ctx: ProfiledContext,
	previous: Previous,
): Promise<CurrencyCode> {
	const sent = isValues(previous) ? previous.currency : undefined;
	const currency =
		sent === undefined ?
			await lockCurrency(tx)
		:	await requireCurrency(tx, sent);
	if (isState(previous) && previous.state === "active")
		await lockGoalLimit(tx, ctx);
	return currency;
}

/** Whether the Goal is already as `previous` says, one version on: this Undo was done before. */
function isUndone(goal: GoalItem, { version, previous }: UndoGoal): boolean {
	if (previous === null || goal.version !== version + 1) return false;
	const time = (value: string | null) =>
		value === null ? null : Date.parse(value);
	if (isState(previous)) {
		return (
			goal.state === previous.state
			&& time(goal.completedAt) === time(previous.completedAt)
			&& time(goal.archivedAt) === time(previous.archivedAt)
			&& goal.completedMinor === previous.completedMinor
		);
	}
	return Object.entries(previous).every(
		([field, value]) =>
			field === "currency"
			|| value === undefined
			|| goal[field as keyof GoalItem] === value,
	);
}

/** 409 unless every row is at the version the client named, and on a Goal that is locked: a row
 * that moved after `goalsOfRows` read it is on one that is not. */
function requireUnchanged(
	rows: readonly Transaction[],
	named: GoalUndoBody["transactions"],
	lockedGoals: readonly string[],
): void {
	const versions = new Map(named.map((row) => [row.id, row.version]));
	const unchanged = rows.every(
		(row) =>
			versions.get(row.id) === row.version
			&& (row.goalId === null || lockedGoals.includes(row.goalId)),
	);
	if (!unchanged) throw new ApiError("version_conflict");
}

/**
 * The rows Undo takes (BR-F06-32): Goal rows the user made and, with them, at most one expense
 * that a withdrawal of the same amount paid. An expense whose withdrawal is gone is refused, so
 * no Undo does half of what it says. The undo of a create takes its opening amount and no other.
 */
function requireUndoable(rows: readonly Transaction[], goal: UndoGoal | null): void {
	const expenses = rows.filter((row) => row.goalId === null);
	const paid = expenses.every(
		(expense) =>
			expense.type === "expense"
			&& rows.some(
				(row) =>
					row.type === "goal_withdrawal"
					&& row.amountMinor === expense.amountMinor,
			),
	);
	const made = rows.every((row) => row.source === "manual");
	if (!made || !paid || expenses.length > 1) throw cannotUndo();
	if (goal?.previous !== null) return;
	const opening = rows.every(
		(row) => row.type === "goal_contribution" && row.goalId === goal.id,
	);
	if (!opening) throw cannotUndo();
}

/** An earlier state the Goal may return to: active from completed or archived, or the state a
 * Reopen left. Its times lie between the Goal's creation and now, and `completedMinor` reached
 * the target. */
function requireEarlierState(
	ctx: ProfiledContext,
	goal: GoalItem,
	previous: GoalEarlierState,
): void {
	if ((goal.state === "active") === (previous.state === "active"))
		throw cannotUndo("goal.previous.state");
	// A Goal made on a clock that runs ahead ended no earlier than it was made (BR-F06-10).
	const latest = Math.max(Date.parse(goal.createdAt), ctx.now.getTime());
	const inTime = (at: string) => {
		const time = Date.parse(at);
		return time >= Date.parse(goal.createdAt) && time <= latest;
	};
	for (const field of ["completedAt", "archivedAt"] as const) {
		const at = previous[field];
		if (at !== null && !inTime(at)) throw cannotUndo(`goal.previous.${field}`);
	}
	if (
		previous.completedMinor !== null
		&& previous.completedMinor < goal.targetMinor
	)
		throw cannotUndo("goal.previous.completedMinor");
}

/** Whether the Goal itself may go back to `previous` (BR-F06-32). */
async function requireReversible(
	tx: Tx,
	ctx: ProfiledContext,
	goal: GoalItem,
	previous: Previous,
	rows: readonly Transaction[],
): Promise<void> {
	if (isState(previous)) {
		requireEarlierState(ctx, goal, previous);
		if (previous.state === "active") await requireFreeSlot(tx, ctx);
	} else if (isValues(previous)) {
		if (!goalAccepts(goal).edit) throw readOnlyRefusal(goal, M.cannotUndo);
		// A date that has passed may come back; one no create or edit takes may not.
		const { targetDate } = previous;
		if (targetDate != null && targetDate > targetDateMax(ctx.today))
			throw cannotUndo("goal.previous.targetDate");
	} else if (goal.transactionCount > rows.length) {
		throw new ApiError("has_dependents", {
			message: createUndoBlockedMessage(goal.name),
			details: { count: goal.transactionCount },
		});
	}
}

/**
 * The Goals' rules, judged by what Undo leaves (BR-F06-32): a contribution is removed only from an
 * active, unlocked Goal, a withdrawal from any that is not locked, and none ends below zero.
 * `after` is every Goal the user then has, since the locks depend on all of them.
 */
function requireRules(
	ctx: ProfiledContext,
	after: readonly GoalItem[],
	rows: readonly Transaction[],
): void {
	const lockedIds = lockedGoalIds(after, goalLimit(ctx));
	for (const goal of after) {
		const removed = rows.filter((row) => row.goalId === goal.id);
		if (removed.length === 0) continue;
		const left = { ...goal, locked: lockedIds.has(goal.id) };
		const accepts = goalAccepts(left);
		const allowed = removed.every(({ type }) =>
			type === "goal_contribution" ? accepts.contribution : accepts.withdrawal,
		);
		if (!allowed) throw readOnlyRefusal(left, M.cannotUndo);
		const effect = removed.reduce((sum, row) => sum + effectOf(row), 0);
		if (goal.progressMinor - effect < 0) throw cannotUndo();
	}
}

/** Every Goal the user has once Undo is done: without the one a create made, and with an earlier
 * state put back. */
function goalsAfter(
	all: readonly GoalItem[],
	goal: GoalItem | undefined,
	previous: Previous,
): GoalItem[] {
	if (previous === null) return all.filter((each) => each !== goal);
	if (!isState(previous)) return [...all];
	return all.map((each) => (each === goal ? { ...each, ...previous } : each));
}

async function deleteRows(tx: Tx, rows: readonly Transaction[]): Promise<void> {
	if (rows.length === 0) return;
	await tx.execute(
		sql`DELETE FROM app.transactions
		WHERE id = ANY(${idList(rows.map((row) => row.id))})`,
	);
}

/** Puts the Goal back, one version on, or deletes the one a create made. Its rows are gone. */
async function restoreGoal(
	tx: Tx,
	ctx: ProfiledContext,
	goal: GoalItem,
	previous: Previous,
): Promise<void> {
	const { id } = goal;
	if (previous === null) {
		await tx.execute(sql`DELETE FROM app.goals WHERE id = ${id}::uuid`);
		return;
	}
	const next = { ...goal, ...withoutUndefined(previous) };
	await tx.execute(
		sql`UPDATE app.goals SET name = ${next.name}, target_minor = ${next.targetMinor},
			target_date = ${next.targetDate}, icon = ${next.icon}, color = ${next.color},
			state = ${next.state}, completed_at = ${next.completedAt},
			completed_minor = ${next.completedMinor}, archived_at = ${next.archivedAt},
			version = version + 1, updated_at = ${ctx.now.toISOString()}
		WHERE id = ${id}::uuid`,
	);
}

/** The values sent, without those left out, which would otherwise hide the stored ones. */
const withoutUndefined = (previous: NonNullable<Previous>): Partial<GoalItem> =>
	Object.fromEntries(
		Object.entries(previous).filter(([, value]) => value !== undefined),
	);

/**
 * `POST /api/goals/undo` (BR-F06-32, D-685): deletes the rows a write made and puts its Goal back,
 * in one transaction. The client names both; the earlier write is never looked up. In this order:
 * 1. The body (`goalUndoSchema`): 422 with field paths.
 * 2. The profile lock (D-213), with the currency when a target is put back; the limit lock when a
 *    Goal becomes active; every Goal the request touches, in id order; then the rows (SRV-7).
 * 3. A row the user does not have is skipped. A Goal that is gone is 404, unless the Undo is of
 *    its create. An Undo already done answers 200 again and changes nothing.
 * 4. The versions, the Goal's then the rows': 409, and nothing is undone. So is a row that moved
 *    to another Goal between the read that chose the locks and the locks.
 * 5. The rows Undo takes, then whether the Goal may go back, then the Goals' rules.
 * 6. The rows go, then the Goal goes back.
 */
export async function undoGoalWrite(
	tx: Tx,
	ctx: ProfiledContext,
	input: unknown,
): Promise<GoalUndone> {
	const parsed = goalUndoSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	const { transactions: named, goal: undo } = parsed.data;
	const previous = undo?.previous ?? null;

	const currency = await lockForUndo(tx, ctx, previous);
	const ids = named.map((row) => row.id);
	const touched = await goalsOfRows(tx, ids);
	if (undo) touched.push(undo.id);
	const all = await lockAndReadGoals(tx, ctx, touched);
	const rows = await lockRows(tx, ids);

	const answer = async (deletedTransactions: number): Promise<GoalUndone> => ({
		goals: await getGoalItems(tx, ctx, touched),
		deletedTransactions,
		currency,
	});
	const goal = all.find(({ id }) => id === undo?.id);
	if (!goal && previous !== null) throw goalNotFound();
	const done = !undo || !goal || isUndone(goal, undo);
	if (rows.length === 0 && done) return answer(0);

	if (undo && goal) requireVersion(goal, undo.version, currency);
	requireUnchanged(rows, named, touched);
	requireUndoable(rows, undo);
	if (undo && goal) await requireReversible(tx, ctx, goal, previous, rows);
	requireRules(ctx, goalsAfter(all, goal, previous), rows);

	await deleteRows(tx, rows);
	if (goal) await restoreGoal(tx, ctx, goal, previous);
	return answer(rows.length);
}
