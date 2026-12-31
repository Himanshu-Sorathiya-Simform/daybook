import { moneyOf } from "@/lib/budgets/labels";
import { formatShortDate } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { oldestFirst } from "@/lib/goals/locks";
import { goalsText } from "@/lib/goals/messages";

/** Which Goals stay editable after Premium ends: the choose dialog (BR-F06-40). */

/** The Goals it lists: every active one, oldest first. */
export const choosable = (items: readonly GoalItem[]): GoalItem[] =>
	items.filter((goal) => goal.state === "active").toSorted(oldestFirst);

/** The ids of the Goals that are editable now, which start checked. */
export const editableIds = (items: readonly GoalItem[]): string[] =>
	choosable(items)
		.filter((goal) => !goal.locked)
		.map((goal) => goal.id);

/** "Choose 3 Goals to keep editable". */
export const chooseTitle = (limit: number): string =>
	`Choose ${goalsText(limit)} to keep editable`;

/** "₹10,000.00 of ₹1,00,000.00 · last added 2 Oct", or "· nothing added yet". */
export function chooseDetail(goal: GoalItem, f: GoalFormats): string {
	const added =
		goal.lastAddedOn === null ?
			"nothing added yet"
		:	`last added ${formatShortDate(goal.lastAddedOn, f)}`;
	return `${moneyOf(goal.progressMinor, f)} of ${moneyOf(goal.targetMinor, f)} · ${added}`;
}
