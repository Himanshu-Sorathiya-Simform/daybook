import { moneyOf } from "@/lib/budgets/labels";
import { type Month, monthOf } from "@/lib/budgets/months";
import { compareCodeUnits } from "@/lib/compare";
import { formatMonth } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { transactionsText } from "@/lib/goals/messages";
import type { GoalDeleteInput } from "@/lib/goals/schemas";
import { signedMinor } from "@/lib/transactions/labels";
import type { Transaction } from "@/lib/transactions/model";
import { DELETE_TEXT } from "./messages";
import { type Effect, unallocatedEffect } from "./money";
import type { MonthFigure } from "./month-figure";

/** Delete's logic (BR-F06-19, BR-F06-20): what goes with a Goal. */

/** How many months are named, newest first. */
export const NAMED_MONTHS = 3;

/** A month, and what the Goal's Transactions add to its To Goals. */
export type GoalMonth = { month: Month; addedMinor: number };

/** The months a delete changes, newest first. One whose money came in and left again keeps its
 * To Goals, so it is not among them. */
export function changedMonths(
	rows: readonly Pick<Transaction, "type" | "amountMinor" | "occurredOn">[],
): GoalMonth[] {
	const months = new Map<Month, number>();
	for (const row of rows) {
		const month = monthOf(row.occurredOn);
		months.set(month, (months.get(month) ?? 0) - signedMinor(row));
	}
	return [...months]
		.map(([month, addedMinor]) => ({ month, addedMinor }))
		.filter(({ addedMinor }) => addedMinor !== 0)
		.toSorted((a, b) => compareCodeUnits(b.month, a.month));
}

/** "To Goals in October", with the year outside the current one. */
const toGoalsLabel = (month: Month, f: GoalFormats): string =>
	`To Goals in ${formatMonth(month, f, month.slice(0, 4) === f.today.slice(0, 4) ? "name" : "long")}`;

/**
 * What a delete changes: each named month's To Goals, as far as they are known, and what is
 * unallocated, which gets back what is in the Goal. `months` is `"loading"` while the Goal's
 * Transactions are, and `null` when they could not be read; `toGoals` has a figure for each of
 * the months named. A line that could not be read is left out (BR-F06-49).
 */
export function deleteEffects(
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	months: readonly GoalMonth[] | "loading" | null,
	toGoals: readonly MonthFigure[],
	unallocatedMinor: number,
	f: GoalFormats,
): Effect[] {
	const loading = (label: string): Effect => ({
		label,
		before: "",
		after: "",
		isLoading: true,
	});
	const effects: Effect[] = [];
	if (months === "loading") effects.push(loading(DELETE_TEXT.toGoals));
	else if (months !== null) {
		for (const [index, figure] of toGoals.entries()) {
			const { month, addedMinor } = months[index] as GoalMonth;
			const label = toGoalsLabel(month, f);
			if (figure === "loading") effects.push(loading(label));
			else if (figure !== null)
				effects.push({
					label,
					before: moneyOf(figure, f),
					after: moneyOf(figure - addedMinor, f),
				});
		}
	}
	effects.push(unallocatedEffect(unallocatedMinor, progressMinor, f));
	return effects;
}

/** "2 earlier months change too.", or `null` when every month is named. */
export function earlierMonthsText(count: number): string | null {
	const more = count - NAMED_MONTHS;
	if (more <= 0) return null;
	return more === 1 ?
			"1 earlier month changes too."
		:	`${more} earlier months change too.`;
}

/** "Its 3 Transactions are deleted too", before ", so past months change." */
export const rowsGoText = (count: number): string =>
	`Its ${transactionsText(count)} ${count === 1 ? "is" : "are"} deleted too`;

/** "Delete Goal and 3 Transactions", or "Delete Vacation" for one that has none. */
export const deleteLabel = (name: string, count: number): string =>
	count === 0 ? `Delete ${name}` : `Delete Goal and ${transactionsText(count)}`;

/** The request (D-692): how many Transactions the dialog named. */
export const deleteBody = (count: number): GoalDeleteInput =>
	count === 0 ? {} : { withTransactions: true, count };
