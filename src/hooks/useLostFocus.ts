import { type RefObject, useEffect, useRef } from "react";

/** How many frames it waits for a dialog or a drawer to finish closing. */
const WAIT_FRAMES = 60;
/** Frames without one before the focus counts as lost: a dialog gives it back a frame late. */
const CALM_FRAMES = 3;

const OVERLAYS = '[role="dialog"], [role="alertdialog"]';

/** The page's add button takes the focus when no row can: `{...PAGE_ADD}` marks it. */
export const PAGE_ADD = { "data-page-add": "" } as const;

/** The page's add buttons, in order: a page may draw one for each width and hide the other. */
export const pageAddButtons = (area: HTMLElement | null) => [
	...(area?.querySelectorAll<HTMLElement>("[data-page-add]") ?? []),
];

/** The selector of the row with the key `id`. */
export const rowSelector = (id: string) => `[data-key="${CSS.escape(id)}"]`;

/**
 * Gives the focus a place when what had it is gone: a notice's Undo once it is sent or refused, a
 * row's button once its write is saved, an idea's card once its Goal is made (NFR-13). Each time
 * `step` changes it waits for any dialog to close and, only when nothing has the focus by then,
 * focuses the first element `row` selects in `area`, or the page's add button (`PAGE_ADD`) when
 * there is none. The last `row` named counts until another is. Focus that is somewhere stays
 * there. With `within`, one dialog stays open: it waits for any other over it, and unless the
 * focus is in that dialog, it goes back to that element of it.
 */
export function useLostFocus(
	area: RefObject<HTMLElement | null>,
	step: string,
	row: string | null,
	within: RefObject<HTMLElement | null> | null = null,
) {
	const last = useRef(step);
	const target = useRef(row);
	useEffect(() => {
		if (row !== null) target.current = row;
	}, [row]);
	useEffect(() => {
		if (last.current === step) return;
		last.current = step;
		// The dialog that stays open.
		const staying = within ? 1 : 0;
		let left = WAIT_FRAMES;
		let calm = 0;
		let frame = 0;
		const look = () => {
			const open = document.querySelectorAll(OVERLAYS).length;
			calm = open > staying ? 0 : calm + 1;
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
			const found =
				target.current === null ?
					null
				:	area.current?.querySelector<HTMLElement>(target.current);
			// A hidden button does not take the focus, so the next one is tried.
			for (const place of found ? [found] : pageAddButtons(area.current)) {
				place.focus();
				if (document.activeElement === place) return;
			}
		};
		frame = requestAnimationFrame(look);
		return () => cancelAnimationFrame(frame);
	}, [step, area, within]);
}
