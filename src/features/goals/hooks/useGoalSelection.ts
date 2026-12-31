import { useState } from "react";

import type { GoalItem } from "@/lib/goals/answers";

/**
 * The Goal the page has selected. One that is gone from the list is no longer selected, and
 * stays unselected if it comes back: it is set while rendering, React's pattern for state that
 * follows what was read.
 */
export function useGoalSelection(items: readonly GoalItem[] | undefined) {
	const [picked, setPicked] = useState<string | null>(null);
	const gone =
		items !== undefined
		&& picked !== null
		&& !items.some((goal) => goal.id === picked);
	if (gone) setPicked(null);
	return { selected: gone ? null : picked, choose: setPicked };
}
