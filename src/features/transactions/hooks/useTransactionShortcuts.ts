import { useHotkey } from "@tanstack/react-hotkeys";

import { DELETE_KEYS } from "@/lib/shortcut-keys";

export type TransactionShortcutsOptions = {
	/** A row is selected and no dialog or drawer holds the keys: E, D and Delete act on it. */
	actionable: boolean;
	/** A row is selected and nothing is open over the page: Escape clears the selection. */
	canClear: boolean;
	onEdit: () => void;
	onDuplicate: () => void;
	onRemove: () => void;
	onClear: () => void;
};

/**
 * The page's keys for the selected row (BR-F03-73): E edits, D duplicates, Delete or Backspace
 * deletes, each only while the selection is actionable. Escape clears the selection, and leaves
 * a text field, a menu or the drawer its own Escape.
 */
export function useTransactionShortcuts({
	actionable,
	canClear,
	onEdit,
	onDuplicate,
	onRemove,
	onClear,
}: TransactionShortcutsOptions) {
	useHotkey("E", onEdit, {
		enabled: actionable,
		meta: { name: "Edit the selected Transaction", group: "Transactions" },
	});
	useHotkey("D", onDuplicate, {
		enabled: actionable,
		meta: { name: "Duplicate it", group: "Transactions" },
	});
	// A held key deletes one row, not one for each repeat (D-673).
	useHotkey(DELETE_KEYS, onRemove, {
		enabled: actionable,
		requireReset: true,
		meta: { name: "Delete it", group: "Transactions" },
	});
	useHotkey("Escape", onClear, {
		enabled: canClear,
		ignoreInputs: true,
		ignoreDefaultPrevented: true,
		meta: { name: "Clear the selection", group: "Transactions" },
	});
}
