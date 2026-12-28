import "server-only";
import type { CurrencyCode } from "@/lib/currency";
import type { GoalItem, GoalMoneyMoved } from "@/lib/goals/answers";
import { GOAL_MESSAGES as M } from "@/lib/goals/messages";
import { goalShareSchema, goalTakeOutSchema } from "@/lib/goals/schemas";
import { isUuid } from "@/lib/ids";
import type { Transaction } from "@/lib/transactions/model";
import { ApiError, fromZodError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency } from "../currency";
import { requireEntryDates } from "../transactions/dates";
import type { NewTransaction } from "../transactions/insert";
import type { Tx } from "../with-user";
import { goalMissing, judgeNewRow } from "./checks";
import { goalNotFound, lockAndReadGoals } from "./lock";
import { insertAll, requireTakeOutDates, takeOutRows, writtenBefore } from "./money";
import { getGoalItems } from "./read";

/** The two requests that only move money, Take out and Share out (BR-F06-25, BR-F06-26). */

export type MoneyMoved = { moved: GoalMoneyMoved; created: boolean };

/** The ids of the Goals the rows are on. */
const goalIdsOf = (rows: readonly Pick<Transaction, "goalId">[]): string[] =>
	rows.flatMap(({ goalId }) => (goalId === null ? [] : [goalId]));

/**
 * Writes `rows`, all or none, in BR-F06-44's order: the profile lock (D-213); the answer to a
 * retry; the currency; the dates; the Goals, locked in id order; the retry once more, since a copy
 * of this request may have committed while it waited; what each Goal accepts, and its floor; then
 * the rows. Money changes no Goal's version.
 */
async function moveMoney(
	tx: Tx,
	ctx: ProfiledContext,
	rows: readonly NewTransaction[],
	sent: CurrencyCode,
	checks: {
		dates: () => void;
		goals: (goals: ReadonlyMap<string, GoalItem>) => void;
	},
): Promise<MoneyMoved> {
	const currency = await lockCurrency(tx);
	const answer = async (
		transactions: Transaction[],
		created: boolean,
	): Promise<MoneyMoved> => {
		const goals = await getGoalItems(tx, ctx, goalIdsOf(rows));
		return { moved: { goals, transactions, currency }, created };
	};
	const before = await writtenBefore(tx, rows);
	if (before) return answer(before, false);

	if (sent !== currency) throw new ApiError("currency_mismatch");
	checks.dates();
	const goals = await lockAndReadGoals(tx, ctx, goalIdsOf(rows));
	const meanwhile = await writtenBefore(tx, rows);
	if (meanwhile) return answer(meanwhile, false);
	checks.goals(new Map(goals.map((goal) => [goal.id, goal])));
	return answer(await insertAll(tx, ctx, rows), true);
}

/**
 * `POST /api/goals/[id]/take-out` (BR-F06-25): a withdrawal from the Goal and, when asked, the
 * expense it paid or another Goal's contribution. The Goal the money leaves is judged first: 404
 * when it is missing, `goal_read_only` when locked, and at most what is in it.
 */
export async function takeOut(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	input: unknown,
): Promise<MoneyMoved> {
	if (!isUuid(id)) throw goalNotFound();
	const parsed = goalTakeOutSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	const { currency, ...body } = parsed.data;
	const goalId = id.toLowerCase();
	const toGoalId = body.to.kind === "goal" ? body.to.goalId : null;
	if (toGoalId === goalId) {
		throw new ApiError("validation_failed", {
			fields: { "to.goalId": M.sameGoal },
		});
	}

	const { amountMinor } = body;
	return moveMoney(tx, ctx, takeOutRows(goalId, body), currency, {
		dates: () => requireTakeOutDates(ctx, body),
		goals: (goals) => {
			if (!goals.has(goalId)) throw goalNotFound();
			judgeNewRow(ctx, goals, {
				type: "goal_withdrawal",
				amountMinor,
				goalId,
			});
			if (toGoalId === null) return;
			judgeNewRow(
				ctx,
				goals,
				{ type: "goal_contribution", amountMinor, goalId: toGoalId },
				{ goalId: "to.goalId", amountMinor: "amountMinor" },
			);
		},
	});
}

/** `POST /api/goals/share` (BR-F06-26): one contribution to each of 1 to 50 Goals. The first Goal,
 * in the request's order, that is missing or takes none refuses them all, named in
 * `details.goalId`. */
export async function shareOut(
	tx: Tx,
	ctx: ProfiledContext,
	input: unknown,
): Promise<MoneyMoved> {
	const parsed = goalShareSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	const { items, currency, ...dates } = parsed.data;

	const rows = items.map((item): NewTransaction => ({
		...item,
		...dates,
		type: "goal_contribution",
		category: null,
		payee: null,
		description: null,
		note: null,
	}));
	return moveMoney(tx, ctx, rows, currency, {
		dates: () =>
			requireEntryDates(ctx, {
				...dates,
				ids: Object.fromEntries(
					items.map(({ id }, index) => [`items.${index}.id`, id]),
				),
			}),
		goals: (goals) => {
			for (const [index, { goalId, amountMinor }] of items.entries()) {
				const at = {
					goalId: `items.${index}.goalId`,
					amountMinor: `items.${index}.amountMinor`,
				};
				if (!goals.has(goalId)) throw goalMissing(at.goalId, { goalId });
				judgeNewRow(
					ctx,
					goals,
					{ type: "goal_contribution", amountMinor, goalId },
					at,
				);
			}
		},
	});
}
