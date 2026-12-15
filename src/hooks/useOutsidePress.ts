import { type RefObject, useEffect } from "react";

/**
 * Calls `onPress` when a pointer (mouse, touch or pen) goes down outside `ref`'s element, for
 * a floating layer that closes on a press elsewhere, such as the Dashboard's day popover. It
 * listens only while `isActive`, in the capture phase, so a handler further down that stops the
 * event cannot hide the press. "Outside" is the DOM's: a layer drawn in a portal, such as the
 * month menu, is outside an element it was opened from. The press itself goes on to what it
 * hit, and focus is left where the press puts it.
 */
export function useOutsidePress(
	ref: RefObject<HTMLElement | null>,
	onPress: () => void,
	isActive: boolean,
): void {
	useEffect(() => {
		if (!isActive) return;
		const listener = (event: PointerEvent) => {
			const root = ref.current;
			if (
				root
				&& event.target instanceof Node
				&& !root.contains(event.target)
			) {
				onPress();
			}
		};
		document.addEventListener("pointerdown", listener, true);
		return () => document.removeEventListener("pointerdown", listener, true);
	}, [ref, onPress, isActive]);
}
