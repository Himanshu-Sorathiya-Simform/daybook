import "server-only";
import { sql } from "drizzle-orm";
import type { CurrencyCode } from "@/lib/currency";
import { numberLocaleOf } from "@/lib/geo";
import type { GoalItem, GoalWritten } from "@/lib/goals/answers";
import { endedAt, stateRefusal } from "@/lib/goals/changes";
import { GOAL_MESSAGES as M, staleMoneyMessage } from "@/lib/goals/messages";
import {
	type GoalEditBody,
	goalEditSchema,
	type GoalStateBody,
	goalStateSchema,
	isStateChange,
	targetDateIssue,
} from "@/lib/goals/schemas";
import { isUuid } from "@/lib/ids";
import { formatMoney } from "@/lib/money";
import { changedAtIssues } from "@/lib/subscriptions/schemas";
import { ApiError, fromZodError, refuseIssues } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency, requireCurrency } from "../currency";
import type { Tx } from "../with-user";
import { judgeNewRow, readOnlyRefusal, requireAccepts } from "./checks";
import { goalLimit, lockGoalLimit, requireFreeSlot } from "./limit";
import { goalNotFound, lockGoalItem, requireVersion } from "./lock";
import { insertAll, requireTakeOutDates, takeOutRows, writtenBefore } from "./money";
import { getGoalItem } from "./read";

const invalid = (field: string, message: string, details = {}) =>
	new ApiError("validation_failed", { fields: { [field]: message }, details });

/**
 * `PATCH /api/goals/[id]` at `If-Match` `version`: an edit, or a state change with the money it
 * moves. BR-F06-47 sets the order of the checks, and the first failure answers.
 */
export async function changeGoal(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	version: number,
	input: unknown,
): Promise<GoalWritten> {
	if (!isUuid(id)) throw goalNotFound();
	// The database answers ids in lower case, and the Goals below are looked up by them.
	const goalId = id.toLowerCase();
	if (isStateChange(input)) {
		const parsed = goalStateSchema.safeParse(input);
		if (!parsed.success) throw fromZodError(parsed.error);
		return changeState(tx, ctx, goalId, version, parsed.data);
	}
	const parsed = goalEditSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	return editGoal(tx, ctx, goalId, version, parsed.data);
}

/** The Goal as it now is, for an answer. This transaction holds its lock. */
async function answer(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	currency: CurrencyCode,
	transactions: GoalWritten["transactions"] = [],
): Promise<GoalWritten> {
	const goal = await getGoalItem(tx, ctx, id);
	if (!goal) throw goalNotFound();
	return { goal, transactions, currency };
}

/** An edit (BR-F06-03, BR-F06-05): only on an active, unlocked Goal, even when nothing differs.
 * A value sent as it is stored is no change and is not judged again, so a target date that has
 * passed may be sent back. With nothing changed the Goal keeps its version. */
async function editGoal(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	version: number,
	{ currency: sent, ...body }: GoalEditBody,
): Promise<GoalWritten> {
	const currency =
		sent === undefined ?
			await lockCurrency(tx)
		:	await requireCurrency(tx, sent);
	const { goal } = await lockGoalItem(tx, ctx, id);
	requireVersion(goal, version, currency);
	requireAccepts(ctx, goal, "edit");

	const next = {
		name: body.name ?? goal.name,
		targetMinor: body.targetMinor ?? goal.targetMinor,
		targetDate:
			body.targetDate === undefined ? goal.targetDate : body.targetDate,
		icon: body.icon ?? goal.icon,
		color: body.color ?? goal.color,
	};
	if (next.targetDate !== goal.targetDate) {
		const issue = targetDateIssue(next.targetDate, ctx.today);
		if (issue !== null) throw invalid("targetDate", issue);
	}
	const fields = Object.keys(next) as (keyof typeof next)[];
	if (fields.every((field) => next[field] === goal[field]))
		return { goal, transactions: [], currency };

	await tx.execute(
		sql`UPDATE app.goals SET name = ${next.name}, target_minor = ${next.targetMinor},
			target_date = ${next.targetDate}, icon = ${next.icon}, color = ${next.color},
			version = version + 1, updated_at = ${ctx.now.toISOString()}
		WHERE id = ${id}::uuid`,
	);
	return answer(tx, ctx, id, currency);
}

/** 422 unless `amountMinor` is all the Goal holds (BR-F06-43), so the user never confirms one
 * figure and gets another. `details` carries the real one. */
function requireWholeAmount(
	ctx: ProfiledContext,
	{ name, progressMinor }: GoalItem,
	amountMinor: number,
): void {
	if (amountMinor === progressMinor) return;
	const { currency, country } = ctx.profile;
	const message =
		progressMinor === 0 ?
			M.noMoneyToMove
		:	staleMoneyMessage(
				name,
				formatMoney(progressMinor, currency, numberLocaleOf(country)),
			);
	throw invalid("money.amountMinor", message, { progressMinor });
}

/** The money a Complete or an Archive takes out: all the Goal holds, and, when it goes to another
 * Goal, a contribution that one takes. */
function requireTakeOut(
	ctx: ProfiledContext,
	goal: GoalItem,
	goals: ReadonlyMap<string, GoalItem>,
	{ amountMinor, to }: NonNullable<GoalStateBody["takeOut"]>,
): void {
	requireWholeAmount(ctx, goal, amountMinor);
	if (to.kind !== "goal") return;
	judgeNewRow(
		ctx,
		goals,
		{ type: "goal_contribution", amountMinor, goalId: to.goalId },
		{ goalId: "money.to.goalId", amountMinor: "money.amountMinor" },
	);
}

/** The end time and the amount a Goal keeps in `state` (BR-F06-10). `completedMinor` is what it
 * held before any money left (D-680). */
function endingOf(
	ctx: ProfiledContext,
	{ createdAt, progressMinor }: GoalItem,
	{ state, changedAt }: GoalStateBody,
): Pick<GoalItem, "completedAt" | "completedMinor" | "archivedAt"> {
	const none = { completedAt: null, completedMinor: null, archivedAt: null };
	if (state === "active") return none;
	const ended = endedAt(changedAt, { createdAt, now: ctx.now });
	return state === "completed" ?
			{ ...none, completedAt: ended, completedMinor: progressMinor }
		:	{ ...none, archivedAt: ended };
}

/** Refuses a transition BR-F06-10's table does not have, a locked Goal's Complete, and a Complete
 * below the target, in that order. */
function requireTransition(
	ctx: ProfiledContext,
	goal: GoalItem,
	state: GoalStateBody["state"],
): void {
	const refusal = stateRefusal(goal, state, goalLimit(ctx));
	if (!refusal) return;
	const { code, message } = refusal;
	if (code === "validation_failed") throw invalid("state", message);
	if (code === "goal_read_only") throw readOnlyRefusal(goal, message);
	throw new ApiError(code, { message });
}

/**
 * Complete, Archive or Reopen, with the money that leaves in the same transaction (BR-F06-07 to
 * BR-F06-10, BR-F06-43). The Goal and the one its money goes to are locked together, before
 * either is judged.
 */
async function changeState(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	version: number,
	body: GoalStateBody,
): Promise<GoalWritten> {
	const { state, changedAt, takeOut } = body;
	const toGoalId = takeOut?.to.kind === "goal" ? takeOut.to.goalId : null;
	if (toGoalId === id) throw invalid("money.to.goalId", M.sameGoal);

	const currency =
		takeOut ?
			await requireCurrency(tx, takeOut.currency)
		:	await lockCurrency(tx);
	if (state === "active") await lockGoalLimit(tx, ctx);
	refuseIssues(changedAtIssues(changedAt, ctx.now));
	if (takeOut) requireTakeOutDates(ctx, takeOut, "money.");

	const { goal, goals } = await lockGoalItem(
		tx,
		ctx,
		id,
		toGoalId === null ? [] : [toGoalId],
	);
	const rows = takeOut ? takeOutRows(id, takeOut) : [];
	const before = rows.length > 0 ? await writtenBefore(tx, rows) : null;
	if (before) return { goal, transactions: before, currency };

	requireVersion(goal, version, currency);
	requireTransition(ctx, goal, state);
	if (state === "active") await requireFreeSlot(tx, ctx);
	if (takeOut) requireTakeOut(ctx, goal, goals, takeOut);

	const ending = endingOf(ctx, goal, body);
	await tx.execute(
		sql`UPDATE app.goals SET state = ${state},
			completed_at = ${ending.completedAt},
			completed_minor = ${ending.completedMinor},
			archived_at = ${ending.archivedAt},
			version = version + 1, updated_at = ${ctx.now.toISOString()}
		WHERE id = ${id}::uuid`,
	);
	const transactions = rows.length > 0 ? await insertAll(tx, ctx, rows) : [];
	return answer(tx, ctx, id, currency, transactions);
}
