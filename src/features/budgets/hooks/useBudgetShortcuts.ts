import { useHotkey } from "@tanstack/react-hotkeys";

import { DELETE_KEYS } from "@/lib/shortcut-keys";

import type { ExpenseCategory } from "@/lib/budgets/model";

export type BudgetShortcutsOptions = {
	/** The selected category, or `null` for none. */
	selected: ExpenseCategory | null;
	/** Which keys act on the selection, as its buttons do: none while a dialog is open. */
	keys: { changeLimit: boolean; stop: boolean; remove: boolean };
	onChangeLimit: (category: ExpenseCategory) => void;
	onStop: (category: ExpenseCategory) => void;
	onDelete: (category: ExpenseCategory) => void;
	onClear: () => void;
};

/**
 * The page's keys for the selected category (BR-F04-32, D-573): L changes the limit, S stops
 * budgeting, Delete or Backspace deletes, each on only while the selection's buttons offer it.
 * Escape clears the selection, and leaves a text field, a menu, the month grid or a dialog its
 * own Escape.
 */
export function useBudgetShortcuts({
	selected,
	keys,
	onChangeLimit,
	onStop,
	onDelete,
	onClear,
}: BudgetShortcutsOptions) {
	useHotkey("Escape", onClear, {
		enabled: selected !== null,
		ignoreInputs: true,
		ignoreDefaultPrevented: true,
		meta: { name: "Clear the selection", group: "Budgets" },
	});
	// Each is on only while the selection has a record, which needs a selection.
	const onSelected = (act: (category: ExpenseCategory) => void) => () => {
		if (selected !== null) act(selected);
	};
	useHotkey("L", onSelected(onChangeLimit), {
		enabled: keys.changeLimit,
		meta: { name: "Change the limit", group: "Budgets" },
	});
	useHotkey("S", onSelected(onStop), {
		enabled: keys.stop,
		requireReset: true,
		meta: { name: "Stop budgeting", group: "Budgets" },
	});
	useHotkey(DELETE_KEYS, onSelected(onDelete), {
		enabled: keys.remove,
		requireReset: true,
		meta: { name: "Delete the Budget", group: "Budgets" },
	});
}
