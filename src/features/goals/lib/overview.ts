import { moneyOf } from "@/lib/budgets/labels";
import type { GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";

export type OverviewRow = { label: string; amount: string; note: string };

/** "Each month" (BR-F06-23): what every date needs together, over the Goals that can still be
 * added to; what has been going in, over every active Goal whose pace is above zero; and what
 * is kept, left out before the first full month. */
export function overviewRows(
	{ items, summary }: Pick<GoalList, "items" | "summary">,
	f: GoalFormats,
): OverviewRow[] {
	const dated = items.filter(
		(goal) => goal.requiredStatus === "monthly" && !goal.locked,
	);
	const needed = dated.reduce((sum, g) => sum + (g.requiredMonthlyMinor ?? 0), 0);
	const adding = items.reduce((sum, g) => sum + Math.max(0, g.paceMinor ?? 0), 0);
	const rows: OverviewRow[] = [
		{
			label: "To make every date",
			amount: moneyOf(needed, f),
			note:
				dated.length > 0 ?
					dated.map((goal) => goal.name).join(", ")
				:	"No Goal has a date ahead",
		},
		{
			label: "You've been adding",
			amount: moneyOf(adding, f),
			note: "Average of the last 3 full months, or fewer for newer Goals",
		},
	];
	if (summary.keptMonthlyMinor !== null)
		rows.push({
			label: "You keep",
			amount: moneyOf(summary.keptMonthlyMinor, f),
			note: "Income minus spending, before Goals, on average",
		});
	return rows;
}
