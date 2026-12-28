import { useHotkey } from "@tanstack/react-hotkeys";

import { DELETE_KEYS } from "@/lib/shortcut-keys";

import { type MenuAction, shortcutAction, type ShortcutKey } from "../lib/menu";
import type { SubscriptionItem, SubscriptionsLocale } from "../lib/types";

export type SubscriptionShortcutsOptions = {
	/** The selected Subscription, or `null` for none. */
	item: SubscriptionItem | null;
	/** A dialog, or the conflict view of a refused write, takes the keys: the page behind rests. */
	covered: boolean;
	locale: SubscriptionsLocale;
	onEdit: (id: string) => void;
	/** The menu item a key acts as (D-630). */
	onAction: (action: MenuAction, id: string) => void;
	onClear: () => void;
};

/**
 * The page's keys for the selected Subscription (BR-F05-45, D-630). E edits. S, P, R, C and
 * Delete or Backspace act as the selection's menu items do, and only where it offers them, so a
 * press that finds none does nothing. Escape clears the selection, and leaves a text field, a
 * menu or a dialog its own Escape. While a dialog or the conflict view is up, none of them act.
 */
export function useSubscriptionShortcuts({
	item,
	covered,
	locale,
	onEdit,
	onAction,
	onClear,
}: SubscriptionShortcutsOptions) {
	const active = item !== null && !covered;
	useHotkey("E", () => item && onEdit(item.id), {
		enabled: active,
		meta: { name: "Edit the selected Subscription", group: "Subscriptions" },
	});
	const keyed = (key: ShortcutKey) =>
		active && shortcutAction(key, item, locale) !== null;
	const press = (key: ShortcutKey) => () => {
		const action = item && shortcutAction(key, item, locale);
		if (item && action) onAction(action, item.id);
	};
	// A held key acts once: Skip has no dialog to stop the repeats (D-673).
	useHotkey("S", press("S"), {
		enabled: keyed("S"),
		requireReset: true,
		meta: { name: "Skip the next charge", group: "Subscriptions" },
	});
	useHotkey("P", press("P"), {
		enabled: keyed("P"),
		requireReset: true,
		meta: { name: "Pause or change the pause", group: "Subscriptions" },
	});
	useHotkey("R", press("R"), {
		enabled: keyed("R"),
		requireReset: true,
		meta: { name: "Resume or keep it going", group: "Subscriptions" },
	});
	useHotkey("C", press("C"), {
		enabled: keyed("C"),
		requireReset: true,
		meta: { name: "Cancel or change the end date", group: "Subscriptions" },
	});
	useHotkey(DELETE_KEYS, press("Delete"), {
		enabled: keyed("Delete"),
		requireReset: true,
		meta: { name: "Delete it", group: "Subscriptions" },
	});
	useHotkey("Escape", onClear, {
		enabled: active,
		// Escape in a text field, a menu or a dialog belongs to them.
		ignoreInputs: true,
		ignoreDefaultPrevented: true,
		meta: { name: "Clear the selection", group: "Subscriptions" },
	});
}
