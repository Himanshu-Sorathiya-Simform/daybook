import { useHotkey } from "@tanstack/react-hotkeys";

import { useClearSelection } from "@/hooks/useClearSelection";
import type { GoalItem } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import { DELETE_KEYS } from "@/lib/shortcut-keys";
import { canAddMoney, canTakeOut } from "../lib/money";

export type GoalShortcutsOptions = {
	/** The selected Goal, or `null` for none. */
	goal: GoalItem | null;
	/** A dialog or the conflict view is up: the page behind it rests. */
	isCovered: boolean;
	onAddMoney: (goal: GoalItem) => void;
	onTakeOut: (goal: GoalItem) => void;
	onEdit: (goal: GoalItem) => void;
	onDelete: (goal: GoalItem) => void;
	onClear: () => void;
};

/** The page's keys for the selected Goal (BR-F06-39). A adds money, T takes it out, E edits
 * and Delete or Backspace deletes, each only while the panel offers it, and once however long it
 * is held (D-673). Escape clears the selection, and leaves a text field, a menu or a dialog its
 * own Escape. */
export function useGoalShortcuts({
	goal,
	isCovered,
	onAddMoney,
	onTakeOut,
	onEdit,
	onDelete,
	onClear,
}: GoalShortcutsOptions) {
	const isActive = goal !== null && !isCovered;
	useHotkey("A", () => goal && onAddMoney(goal), {
		enabled: isActive && canAddMoney(goal),
		requireReset: true,
		meta: { name: "Add money to the selected Goal", group: "Goals" },
	});
	useHotkey("T", () => goal && onTakeOut(goal), {
		enabled: isActive && canTakeOut(goal),
		requireReset: true,
		meta: { name: "Take money out of the selected Goal", group: "Goals" },
	});
	useHotkey("E", () => goal && onEdit(goal), {
		enabled: isActive && goalAccepts(goal).edit,
		requireReset: true,
		meta: { name: "Edit the selected Goal", group: "Goals" },
	});
	useHotkey(DELETE_KEYS, () => goal && onDelete(goal), {
		enabled: isActive,
		requireReset: true,
		meta: { name: "Delete the selected Goal", group: "Goals" },
	});
	useClearSelection({ enabled: isActive, group: "Goals", onClear });
}
