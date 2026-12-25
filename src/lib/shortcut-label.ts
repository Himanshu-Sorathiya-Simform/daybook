import { formatForDisplay, type Hotkey } from "@tanstack/react-hotkeys";

/**
 * A shortcut as a hint names it, through the package's own formatter, so the label and the
 * key it listens for resolve `Mod` alike: "Ctrl Enter", or "⌘ Enter" on macOS (BR-F03-48).
 * Modifiers show as symbols on macOS, keys as words, with a space between. Call it in the
 * browser: on the server the package can only guess the platform.
 */
export function shortcutLabel(hotkey: Hotkey): string {
	return formatForDisplay(hotkey, {
		useSymbols: { modifiers: true, keys: false },
		separatorToken: " ",
	});
}
