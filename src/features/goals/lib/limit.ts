import { formatShortDate } from "@/lib/date-format";
import { compareCodeUnits } from "@/lib/compare";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import type { GoalFormats } from "@/lib/goals/labels";
import { LIMIT_TEXT } from "./messages";

/** How many Goals may be active, and how to make room for one more (BR-F06-30). */

type Counted = Pick<GoalSummary, "activeCount" | "limit">;

/** Whether no other Goal can become active. After Premium ends the count can be above it. */
export const isAtLimit = ({ activeCount, limit }: Counted): boolean =>
	limit !== null && activeCount >= limit;

/** Whether a place is free once `goalId` is no longer active: then its Complete or Archive can be
 * undone (BR-F06-31). Always on Premium. */
export function leavesPlace(
	{ items, summary: { limit } }: Pick<GoalList, "items" | "summary">,
	goalId: string,
): boolean {
	const others = items.filter(
		(goal) => goal.state === "active" && goal.id !== goalId,
	);
	return limit === null || others.length < limit;
}

/** "Complete or archive one to make room:", with the number that makes a place (D-701), or "To
 * reopen Vacation, make room first:". */
export function makeRoomText(
	{ activeCount, limit }: { activeCount: number; limit: number },
	reopen: string | null,
): string {
	if (reopen !== null) return `To reopen ${reopen}, make room first:`;
	// The count can be behind the refusal that opened the popover, so it asks for one at least.
	const count = Math.max(activeCount - limit + 1, 1);
	return `Complete or archive ${count === 1 ? "one" : count} to make room:`;
}

/** A Goal in the popover: what tells it apart, and the way out it has. */
export type LimitRow = {
	goal: GoalItem;
	detail: string;
	action: "complete" | "archive";
};

const reachedIt = (goal: GoalItem): boolean => goal.paceStatus === "reached";

/** Every active Goal: those that reached their target, then the least recently added to, with
 * one nothing was added to before any. Ties keep the page's order. */
export function limitRows(items: readonly GoalItem[], f: GoalFormats): LimitRow[] {
	const detailOf = (goal: GoalItem): string => {
		if (reachedIt(goal)) return LIMIT_TEXT.reached;
		return goal.lastAddedOn === null ?
				LIMIT_TEXT.nothingAdded
			:	`Last added ${formatShortDate(goal.lastAddedOn, f)}`;
	};
	return items
		.filter((goal) => goal.state === "active")
		.toSorted(
			(a, b) =>
				Number(reachedIt(b)) - Number(reachedIt(a))
				|| compareCodeUnits(a.lastAddedOn ?? "", b.lastAddedOn ?? ""),
		)
		.map((goal) => ({
			goal,
			detail: detailOf(goal),
			action:
				reachedIt(goal) && goalAccepts(goal).complete ?
					"complete"
				:	"archive",
		}));
}
