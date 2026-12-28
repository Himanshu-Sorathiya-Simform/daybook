import "server-only";
import { type GoalWrite, writeRefusal } from "@/lib/goals/changes";
import {
	belowZeroMessage,
	GOAL_MESSAGES,
	takeOutLimitMessage,
} from "@/lib/goals/messages";
import { numberLocaleOf } from "@/lib/geo";
import { formatMoney } from "@/lib/money";
import type { Transaction } from "@/lib/transactions/model";
import { TRANSACTION_MESSAGES } from "@/lib/transactions/schemas";
import { ApiError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import type { Tx } from "../with-user";
import { goalLimit } from "./limit";
import { type LockedGoal, lockGoals } from "./lock";

/** Step 5 of F03 section 11's check order: the Goals a Transaction's write touches, locked, then
 * their state and floor (BR-F03-13, BR-F03-14). Every refusal here is judged under the locks. */

/** What a write leaves on a Goal: a Goal Transaction's fields that its progress depends on. */
type GoalRow = Pick<Transaction, "type" | "amountMinor"> & { goalId: string };

/** The row's part of its Goal's progress. */
export const effectOf = ({
	type,
	amountMinor,
}: Pick<Transaction, "type" | "amountMinor">) =>
	type === "goal_contribution" ? amountMinor : -amountMinor;

/** 422 `goal_read_only` with what the client needs to say why (BR-F06-11). */
export function readOnlyRefusal(
	{ id: goalId, state, locked }: Pick<LockedGoal, "id" | "state" | "locked">,
	message: string,
): ApiError {
	return new ApiError("goal_read_only", {
		message,
		details: { goalId, state, locked },
	});
}

/** 422 `goal_read_only` unless the Goal takes `write` (BR-F06-11). */
export function requireAccepts(
	ctx: ProfiledContext,
	goal: LockedGoal,
	write: GoalWrite,
): void {
	const message = writeRefusal(goal, write, goalLimit(ctx));
	if (message !== null) throw readOnlyRefusal(goal, message);
}

/** Where a request holds the row's Goal and amount: a Transaction's own fields, or deeper, such as
 * `money.to.goalId`. */
type RowPaths = { goalId: string; amountMinor: string };
const OWN_PATHS: RowPaths = { goalId: "goalId", amountMinor: "amountMinor" };

/** The refusal of a `goalId` that is not one of the user's Goals (BR-F03-13). */
export const goalMissing = (
	path = OWN_PATHS.goalId,
	details: Record<string, unknown> = {},
) =>
	new ApiError("parent_missing", {
		fields: { [path]: TRANSACTION_MESSAGES.goalRequired },
		details,
	});

/**
 * 422 `validation_failed` on `amountMinor` when a Goal holding `restMinor` besides `row` would
 * end below zero (BR-F03-14). A withdrawal names the most it may take; any other change, or a
 * withdrawal from a Goal the rest already leaves short, says what to change first.
 */
function requireFloor(
	ctx: ProfiledContext,
	goal: LockedGoal,
	row: GoalRow | null,
	path = OWN_PATHS.amountMinor,
): void {
	const { name, progressMinor: restMinor } = goal;
	if (restMinor + (row ? effectOf(row) : 0) >= 0) return;
	const { currency, country } = ctx.profile;
	const message =
		row?.type === "goal_withdrawal" && restMinor >= 0 ?
			takeOutLimitMessage(
				name,
				formatMoney(restMinor, currency, numberLocaleOf(country)),
			)
		:	belowZeroMessage(name);
	throw new ApiError("validation_failed", { fields: { [path]: message } });
}

/** Locks a new Goal Transaction's Goal. The caller reads the id again before `judgeNewRow`, so a
 * copy of this create that committed meanwhile is answered, not judged. */
export function lockForCreate(tx: Tx, ctx: ProfiledContext, goalId: string) {
	return lockGoals(tx, ctx, [goalId]);
}

/** A new Goal Transaction against its locked Goal: the Goal exists, takes this type, and does not
 * end below zero. */
export function judgeNewRow(
	ctx: ProfiledContext,
	goals: ReadonlyMap<string, LockedGoal>,
	row: GoalRow,
	at: RowPaths = OWN_PATHS,
): void {
	const goal = goals.get(row.goalId);
	if (!goal) throw goalMissing(at.goalId);
	requireAccepts(
		ctx,
		goal,
		row.type === "goal_contribution" ? "contribution" : "withdrawal",
	);
	requireFloor(ctx, goal, row, at.amountMinor);
}

/**
 * An edit of a Goal Transaction: the Goals it leaves and enters are locked together, then judged.
 * 1. The Goal it enters exists (422 `parent_missing`), and is a demo Goal when the row is demo
 *    data (D-237).
 * 2. Both are active and unlocked, the one it leaves first, whatever the edit changes.
 * 3. Neither ends below zero.
 * A row whose own Goal is gone went with it, so nothing is judged there: the versioned write
 * answers 404 or 409.
 */
export async function checkGoalEdit(
	tx: Tx,
	ctx: ProfiledContext,
	stored: Pick<Transaction, "id" | "demo"> & { goalId: string },
	next: GoalRow,
): Promise<void> {
	const goals = await lockGoals(tx, ctx, [stored.goalId, next.goalId], {
		without: stored.id,
	});
	const from = goals.get(stored.goalId);
	const to = goals.get(next.goalId);
	const moves = stored.goalId !== next.goalId;
	if (moves && !to) throw goalMissing();
	if (moves && stored.demo && !to?.demo) {
		throw new ApiError("validation_failed", {
			fields: { goalId: GOAL_MESSAGES.demoGoalsOnly },
		});
	}
	if (from) requireAccepts(ctx, from, "rowChange");
	if (moves && to) {
		requireAccepts(
			ctx,
			to,
			next.type === "goal_contribution" ? "contribution" : "rowChange",
		);
		if (from) requireFloor(ctx, from, null);
	}
	if (to) requireFloor(ctx, to, next);
}

/** A delete of a Goal Transaction: its Goal is locked, active and unlocked, and does not end
 * below zero without it. A Goal that is gone took the row with it, so the delete finds none. */
export async function checkGoalDelete(
	tx: Tx,
	ctx: ProfiledContext,
	stored: Pick<Transaction, "id"> & { goalId: string },
): Promise<void> {
	const goals = await lockGoals(tx, ctx, [stored.goalId], { without: stored.id });
	const goal = goals.get(stored.goalId);
	if (!goal) return;
	requireAccepts(ctx, goal, "rowChange");
	requireFloor(ctx, goal, null);
}
