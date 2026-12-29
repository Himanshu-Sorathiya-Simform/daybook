import { type Month, monthOf, shiftMonth } from "@/lib/budgets/months";

import type { GoalSummary } from "./answers";
import { averagedMonths, monthlyAverage } from "./figures";
import { AVERAGE_MONTHS } from "./model";

/** The money half of the summary's inputs: what a set of confirmed Transactions adds up to. */
type Money = { spendingMinor: number; toGoalsMinor: number; netMinor: number };

export type GoalSummaryInput = {
	today: string;
	/** The active Goals' count, the limit, and the locks (BR-F06-12, BR-F06-15). */
	locks: Pick<
		GoalSummary,
		"activeCount" | "limit" | "lockedCount" | "needsChoice"
	>;
	/** Every Transaction, all time. */
	total: Money;
	/** The date of the first Transaction, or `null` without one. */
	firstOn: string | null;
	/** The months with Transactions, in any order. A month missing here holds nothing. */
	months: readonly (Money & { key: Month })[];
};

const NOTHING: Money = { spendingMinor: 0, toGoalsMinor: 0, netMinor: 0 };

/** The summary of `GET /api/goals` (BR-F06-36, D-683). What is saved in Goals is To Goals of all
 * time, which is the progress of every Goal together, so it and what is unallocated always add
 * up to everything saved. The averages count the full months since the first Transaction, at
 * most 3, empty ones as zero. */
export function goalSummary({
	today,
	locks,
	total,
	firstOn,
	months,
}: GoalSummaryInput): GoalSummary {
	const month = monthOf(today);
	const byMonth = new Map(months.map((each) => [each.key, each]));
	const back = (count: number) =>
		byMonth.get(shiftMonth(month, -count)) ?? NOTHING;
	const recent = Array.from({ length: AVERAGE_MONTHS }, (_, i) => back(i + 1));
	const covered = firstOn === null ? 0 : averagedMonths(monthOf(firstOn), month);
	const average = (figure: "netMinor" | "spendingMinor") =>
		monthlyAverage(
			recent.map((each) => each[figure]),
			covered,
		);
	return {
		...locks,
		savedMinor: total.toGoalsMinor,
		unallocatedAllTimeMinor: total.netMinor - total.toGoalsMinor,
		netSavingsAllTimeMinor: total.netMinor,
		toGoals: {
			thisMonthMinor: back(0).toGoalsMinor,
			lastMonthMinor: back(1).toGoalsMinor,
		},
		keptMonthlyMinor: average("netMinor"),
		spentMonthlyMinor: average("spendingMinor"),
	};
}
