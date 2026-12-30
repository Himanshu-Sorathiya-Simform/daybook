import { type RefObject, useEffect, useRef } from "react";

/** How many frames it waits for a dialog or a drawer to finish closing. */
const WAIT_FRAMES = 60;
/** Frames without one before the focus counts as lost: a dialog gives it back a frame late. */
const CALM_FRAMES = 3;

const OVERLAYS = '[role="dialog"], [role="alertdialog"]';

/**
 * Gives the focus a place when what had it is gone: an idea's card once its Goal is made, a
 * plan's button once the plan is set, a notice that ended (NFR-13). Each time `step` changes it
 * waits for any dialog to close and, only when nothing has the focus by then, focuses the row
 * of `goalId` in `area`, or the page's New Goal button when there is no such row. Focus that is
 * somewhere stays there. With `within`, one dialog stays open: it waits for any other over it,
 * and unless the focus is in that dialog, it goes back to that element of it.
 */
export function useLostFocus(
	area: RefObject<HTMLElement | null>,
	step: string,
	goalId: string | null,
	within: RefObject<HTMLElement | null> | null = null,
) {
	const last = useRef(step);
	const target = useRef(goalId);
	useEffect(() => {
		if (goalId !== null) target.current = goalId;
	}, [goalId]);
	useEffect(() => {
		if (last.current === step) return;
		last.current = step;
		let left = WAIT_FRAMES;
		let calm = 0;
		let frame = 0;
		const look = () => {
			const open = document.querySelectorAll(OVERLAYS).length;
			calm = open > (within ? 1 : 0) ? 0 : calm + 1;
			if (calm < CALM_FRAMES) {
				if (--left > 0) frame = requestAnimationFrame(look);
				return;
			}
			const focused = document.activeElement;
			if (within) {
				// Focus on the page behind the open dialog is lost too.
				const dialog = within.current?.closest(OVERLAYS);
				if (!dialog?.contains(focused)) within.current?.focus();
				return;
			}
			if (focused !== document.body) return;
			const row =
				target.current === null ?
					null
				:	area.current?.querySelector<HTMLElement>(
						`[data-key="${CSS.escape(target.current)}"]`,
					);
			(
				row ?? area.current?.querySelector<HTMLElement>("[data-add-goal]")
			)?.focus();
		};
		frame = requestAnimationFrame(look);
		return () => cancelAnimationFrame(frame);
	}, [step, area, within]);
}
