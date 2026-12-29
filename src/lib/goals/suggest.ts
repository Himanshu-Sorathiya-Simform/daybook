import { goalAccepts } from "./changes";
import type { GoalFigures, GoalState } from "./model";

/** The amounts Add money and Share out start with (BR-F06-26, BR-F06-42). */

type Suggestible = Pick<
	GoalFigures,
	| "requiredStatus"
	| "remainingMinor"
	| "startNowMinor"
	| "paceMinor"
	| "addedThisMonthMinor"
>;

/** The suggested amount for a Goal (BR-F06-42), at most what remains: all of it when it is due
 * this month; else this month's share; else the usual month less what this month already has.
 * 0 for a Goal with no pace yet. Golden: 5,000.00 for each Goal. */
export function suggestedMinor(goal: Suggestible): number {
	const { requiredStatus, remainingMinor, startNowMinor, paceMinor } = goal;
	if (requiredStatus === "dueThisMonth") return remainingMinor;
	if (startNowMinor !== null) return Math.min(startNowMinor, remainingMinor);
	if (paceMinor === null) return 0;
	const left = Math.max(0, paceMinor - goal.addedThisMonthMinor);
	return Math.min(left, remainingMinor);
}

type Shareable = Suggestible & { id: string; state: GoalState; locked: boolean };

/**
 * What Share out starts with (BR-F06-26): a suggestion for each Goal that takes contributions
 * and is below its target, in the order given, which is the page's. Together they never pass
 * `unallocatedMinor`: once it runs out, the last Goal gets what is left and the rest 0.
 */
export function shareSuggestions(
	goals: readonly Shareable[],
	unallocatedMinor: number,
): { goalId: string; amountMinor: number }[] {
	let left = Math.max(0, unallocatedMinor);
	return goals
		.filter((goal) => goalAccepts(goal).contribution && goal.remainingMinor > 0)
		.map((goal) => {
			const amountMinor = Math.min(suggestedMinor(goal), left);
			left -= amountMinor;
			return { goalId: goal.id, amountMinor };
		});
}
