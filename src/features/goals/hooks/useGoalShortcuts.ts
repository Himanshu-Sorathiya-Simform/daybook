import { useHotkey } from "@tanstack/react-hotkeys";

import { useClearSelection } from "@/hooks/useClearSelection";
import type { GoalItem } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";

export type GoalShortcutsOptions = {
	/** The selected Goal, or `null` for none. */
	goal: GoalItem | null;
	/** A dialog or the conflict view is up: the page behind it rests. */
	isCovered: boolean;
	onEdit: (goal: GoalItem) => void;
	onClear: () => void;
};

/** The page's keys for the selected Goal (BR-F06-39). E edits it, only while the panel offers
 * Edit, and once however long it is held (D-673). Escape clears the selection, and leaves a
 * text field, a menu or a dialog its own Escape. */
export function useGoalShortcuts({
	goal,
	isCovered,
	onEdit,
	onClear,
}: GoalShortcutsOptions) {
	const isActive = goal !== null && !isCovered;
	useHotkey("E", () => goal && onEdit(goal), {
		enabled: isActive && goalAccepts(goal).edit,
		requireReset: true,
		meta: { name: "Edit the selected Goal", group: "Goals" },
	});
	useClearSelection({ enabled: isActive, group: "Goals", onClear });
}
