import { compareCodeUnits } from "@/lib/compare";

import { GOAL_MESSAGES as M, chooseExactlyMessage } from "./messages";
import type { GoalRecord } from "./model";

/** Which Goals a lapse of Premium locks (BR-F06-12 to BR-F06-15, D-29, D-258). Computed from the
 * limit on every read and write, never stored. `limit` is the resolved `goals.active.max`: 3 on
 * Free, `null` on Premium. */

type Lockable = Pick<GoalRecord, "id" | "state" | "createdAt" | "keepEditable">;

/** "Oldest first" for Goals: by when each was created, then by id. */
export const oldestFirst = (
	a: Pick<GoalRecord, "id" | "createdAt">,
	b: Pick<GoalRecord, "id" | "createdAt">,
) => compareCodeUnits(a.createdAt, b.createdAt) || compareCodeUnits(a.id, b.id);

/** The ids of the locked Goals (BR-F06-12). None while the active Goals fit the limit; otherwise
 * the picked Goals stay editable, oldest first, topped up with the oldest of the others. Needs
 * every active Goal of the user, in any order; completed and archived ones are ignored. */
export function lockedGoalIds(
	goals: readonly Lockable[],
	limit: number | null,
): ReadonlySet<string> {
	const active = goals.filter((goal) => goal.state === "active");
	if (limit === null || active.length <= limit) return new Set();
	const byAge = [...active].sort(oldestFirst);
	const ranked = [
		...byAge.filter((goal) => goal.keepEditable),
		...byAge.filter((goal) => !goal.keepEditable),
	];
	return new Set(ranked.slice(limit).map((goal) => goal.id));
}

/** Whether the lapse banner asks for a choice (BR-F06-15): some Goal is locked, and no choice
 * was made since Premium last ended. Both instants are ISO text; `lapseSeenAt` comes from F12's
 * plan record and is `null` without one. */
export function needsChoice({
	lockedCount,
	goalsChosenAt,
	lapseSeenAt,
}: {
	lockedCount: number;
	goalsChosenAt: string | null;
	lapseSeenAt: string | null;
}): boolean {
	if (lockedCount === 0) return false;
	if (goalsChosenAt === null) return true;
	return (
		lapseSeenAt !== null
		&& new Date(goalsChosenAt).getTime() < new Date(lapseSeenAt).getTime()
	);
}

/** Why a choice of editable Goals is refused, or `null` (BR-F06-13): locks must exist, and the
 * choice must name exactly `limit` different active Goals. */
export function choiceIssue(
	chosen: readonly string[],
	activeIds: readonly string[],
	limit: number | null,
): string | null {
	if (limit === null || activeIds.length <= limit) return M.nothingToChoose;
	const distinct = new Set(chosen);
	const active = new Set(activeIds);
	const exact =
		chosen.length === limit
		&& distinct.size === limit
		&& chosen.every((id) => active.has(id));
	return exact ? null : chooseExactlyMessage(limit);
}
