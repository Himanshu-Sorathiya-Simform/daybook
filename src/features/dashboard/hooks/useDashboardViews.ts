import { useEffect, useReducer, useRef } from "react";

import { dismissToast, showToast } from "@/components/feedback/showToast";
import { DASHBOARD_VIEW_COOKIE, writeDeviceCookie } from "@/lib/device-cookies";
import { canAddView } from "@/lib/dashboard/views";
import { uuidV7 } from "@/lib/ids";
import type { LayoutWriteAnswer } from "@/lib/dashboard/answers";
import type { DashboardView } from "@/lib/dashboard/views";
import type { WidgetSize } from "@/lib/dashboard/widgets";
import { liveViews, pendingViews, pillsOf, viewOf } from "../lib/viewState";
import type { Sent } from "../lib/viewState";
import { initViews, viewsReducer } from "../lib/viewsReducer";

export type UseDashboardViewsOptions = {
	/** The views the page was rendered with: the user's own, Overview not among them. */
	views: readonly DashboardView[];
	/** The view id this device's cookie named when the page was drawn. */
	viewId: string | null;
};

/** The instant a change is made, which decides which write wins (BR-F08-22). */
const instant = () => new Date().toISOString();

/**
 * The Dashboard's views as the page holds them (BR-F08-25, BR-F08-27, BR-F08-28): the pills, the
 * view shown, New view, Customize mode, Cancel and every edit, applied on screen at once. A view the cookie names
 * that the user does not have shows Overview. The choice of view is written to the device
 * cookie whenever it is known, so the server draws the right one next time, and an id that fell
 * back to Overview is replaced by `overview`. Each edit stamps the view's `changedAt` and
 * announces itself. The views to send are `pending`, and the answer of a send, or its failure,
 * comes back through `saved` and `failed` (BR-F08-22; `useSaveViews` does the sending).
 */
export function useDashboardViews({ views, viewId }: UseDashboardViewsOptions) {
	const [state, dispatch] = useReducer(viewsReducer, undefined, () =>
		initViews(views, viewId),
	);

	useEffect(() => {
		writeDeviceCookie(DASHBOARD_VIEW_COOKIE, state.selectedId);
	}, [state.selectedId]);

	// A notice or a refusal is a toast, which is in sight wherever the user is on a long page;
	// a change is read by the page's live region (D-663).
	const { status } = state;
	const shown = useRef<string | number | null>(null);
	useEffect(() => {
		if (status && status.kind !== "change") {
			// The latest message replaces the one on the screen instead of piling up. The old one is
			// dismissed, not reused by a shared id: a toast shown under the id of one that is about to
			// close inherits its timer, and the new message can vanish with it.
			if (shown.current !== null) dismissToast(shown.current);
			shown.current = showToast(status.text, {
				...(status.kind === "refusal" ? { tone: "error" as const } : {}),
			});
		}
	}, [status]);

	const current = viewOf(state.views, state.selectedId);
	const hidden =
		state.editing ? current.widgets.filter((entry) => entry.hidden) : [];

	return {
		views: state.views,
		pending: pendingViews(state.views, state.synced),
		pills: pillsOf(state.views),
		atLimit: !canAddView(liveViews(state.views).length),
		selectedId: state.selectedId,
		current,
		editing: state.editing,
		status: state.status,
		returnFocus: state.returnFocus,
		barFocus: state.barFocus,
		hidden,
		select: (id: string) => dispatch({ type: "select", id }),
		customize: () => dispatch({ type: "customize" }),
		newView: () => dispatch({ type: "newView", id: uuidV7(), now: instant() }),
		done: () => dispatch({ type: "done" }),
		cancel: () => dispatch({ type: "cancel", now: instant() }),
		move: (id: string, direction: -1 | 1) =>
			dispatch({ type: "move", id, direction, now: instant() }),
		resize: (id: string, size: WidgetSize) =>
			dispatch({ type: "resize", id, size, now: instant() }),
		hide: (id: string) => dispatch({ type: "hide", id, now: instant() }),
		show: (id: string) => dispatch({ type: "show", id, now: instant() }),
		reset: () => dispatch({ type: "reset", now: instant() }),
		rename: (name: string) => dispatch({ type: "rename", name, now: instant() }),
		remove: () => dispatch({ type: "remove", now: instant() }),
		saved: (sent: readonly Sent[], answer: LayoutWriteAnswer) =>
			dispatch({ type: "saved", sent, answer }),
		failed: (stored: readonly DashboardView[] | null) =>
			dispatch({ type: "failed", stored }),
	};
}
