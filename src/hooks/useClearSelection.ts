import { useHotkey } from "@tanstack/react-hotkeys";

/**
 * Escape clears what a page of rows has selected (BR-F03-73, BR-F04-32, BR-F05-45,
 * BR-F06-39). It leaves a text field, a menu or a dialog its own Escape. `group` is the page's
 * name in the list of shortcuts.
 */
export function useClearSelection({
	enabled,
	group,
	onClear,
}: {
	enabled: boolean;
	group: string;
	onClear: () => void;
}) {
	useHotkey("Escape", onClear, {
		enabled,
		ignoreInputs: true,
		ignoreDefaultPrevented: true,
		meta: { name: "Clear the selection", group },
	});
}
