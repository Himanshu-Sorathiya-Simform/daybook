import { moneyOf, percentOf } from "@/lib/budgets/labels";
import { formatDateYear } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalState } from "@/lib/goals/model";
import { todayIn } from "@/lib/time";

/** The day of an instant in the profile's zone, "1 Sept 2026" (TIME-4). */
export const dayOf = (instant: string, f: GoalFormats): string =>
	formatDateYear(todayIn(f.timezone, new Date(instant)), f);

/** The page's groups (BR-F06-22), each in the order the server sent (BR-F06-35). */
export function groupGoals(
	items: readonly GoalItem[],
): Record<GoalState, GoalItem[]> {
	const of = (state: GoalState) => items.filter((goal) => goal.state === state);
	return {
		active: of("active"),
		completed: of("completed"),
		archived: of("archived"),
	};
}

/** "₹16,000.00 still in it", or "in them" for several Goals; `null` when no money is left. */
export function stillInText(
	goals: readonly Pick<GoalItem, "progressMinor">[],
	f: GoalFormats,
): string | null {
	const left = goals.reduce((sum, goal) => sum + goal.progressMinor, 0);
	if (left <= 0) return null;
	return `${moneyOf(left, f)} still in ${goals.length === 1 ? "it" : "them"}`;
}

/** "16.7% · by 31 Mar 2027", or "10.0% · no date". */
export function progressLine(
	{ percentTenths, targetDate }: Pick<GoalItem, "percentTenths" | "targetDate">,
	f: GoalFormats,
): string {
	const date =
		targetDate === null ? "no date" : `by ${formatDateYear(targetDate, f)}`;
	return `${percentOf(percentTenths, f)} · ${date}`;
}

/** The amounts of an ended row: "Reached ₹30,000.00", what it held when it was completed
 * (D-680), or "₹5,000.00 of ₹30,000.00" for an archived one. */
export function endedAmount(goal: GoalItem, f: GoalFormats): string {
	return goal.state === "completed" ?
			`Reached ${moneyOf(goal.completedMinor ?? goal.targetMinor, f)}`
		:	`${moneyOf(goal.progressMinor, f)} of ${moneyOf(goal.targetMinor, f)}`;
}

/** When a Goal ended and what is still in it: "Completed 28 Mar 2027 · ₹30,000.00 still in
 * it", "Archived 4 Jul 2026 · Nothing left in it". The day is the profile zone's (TIME-4). */
export function endedLine(goal: GoalItem, f: GoalFormats): string {
	const completed = goal.state === "completed";
	const at = completed ? goal.completedAt : goal.archivedAt;
	const what = completed ? "Completed" : "Archived";
	const when = at === null ? what : `${what} ${dayOf(at, f)}`;
	return `${when} · ${stillInText([goal], f) ?? "Nothing left in it"}`;
}
