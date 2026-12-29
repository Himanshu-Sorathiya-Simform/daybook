import { useClearSelection } from "@/hooks/useClearSelection";

export type GoalShortcutsOptions = {
	/** The selected Goal's id, or `null` for none. */
	selected: string | null;
	onClear: () => void;
};

/** The page's keys for the selected Goal (BR-F06-39). Escape clears the selection, and leaves
 * a text field, a menu or a dialog its own Escape. */
export function useGoalShortcuts({ selected, onClear }: GoalShortcutsOptions) {
	useClearSelection({ enabled: selected !== null, group: "Goals", onClear });
}
