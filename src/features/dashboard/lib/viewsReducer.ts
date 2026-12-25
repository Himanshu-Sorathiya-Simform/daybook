import {
	hideWidget,
	moveWidget,
	resetWidgets,
	setWidgetSize,
	showWidget,
	type Change,
} from "@/lib/dashboard/customize";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import type { LayoutWriteAnswer } from "@/lib/dashboard/answers";
import type { DashboardView, WidgetEntry } from "@/lib/dashboard/views";
import { OVERVIEW_ID } from "@/lib/dashboard/views";
import type { WidgetSize } from "@/lib/dashboard/widgets";
import {
	applyChange,
	deleteView,
	makeCopy,
	renameView,
	restoreView,
	sameWidgets,
	resolveViewId,
	screenViews,
	type ScreenView,
	type Sent,
	settleViews,
	syncedOf,
	type Synced,
	viewOf,
} from "./viewState";

/** What the user was last told (BR-F08-25, D-663). A `change` (a move, a resize, a hide, an add,
 * a reset) is read by the page's live region and needs nothing more, since the screen shows
 * it. A `notice` (the view is a copy, changes were discarded) and a `refusal` (the last widget
 * cannot be hidden) are shown as a toast too, which is in sight wherever the user is on a long
 * page. `count` changes with every message, so the same words twice are read twice. */
export type Status = {
	text: string;
	kind: "change" | "notice" | "refusal";
	count: number;
};

/** The view as it was when Customize opened on it, which Cancel puts back (BR-F08-25). A view
 * made by New view has none to go back to, so Cancel discards it. */
export type Snapshot =
	{ kind: "existing"; name: string; widgets: WidgetEntry[] } | { kind: "new" };

/** The page's views and where the user is in them (BR-F08-25, BR-F08-27). */
export type ViewsState = {
	/** Every view on screen, deleted ones included as markers. */
	views: ScreenView[];
	/** The version of each view the server is known to hold, which decides what is sent. */
	synced: Synced;
	/** `overview` or the id of one of the user's own live views. */
	selectedId: string;
	/** Customize is open on the selected view, which is then the user's own. */
	editing: boolean;
	/** What Cancel goes back to while Customize is open, else `null`. */
	snapshot: Snapshot | null;
	status: Status | null;
	/** Changes when focus should return to Customize, after Done and after Delete. */
	returnFocus: number;
	/** Changes when focus should go to the bar's title: after a widget is hidden, since the
	 * Hide button that had it is gone (D-659, D-669). */
	barFocus: number;
};

/** What the user does. Ids and times come with the action, so the reducer stays pure. */
export type ViewsAction =
	| { type: "select"; id: string }
	| { type: "customize" }
	| { type: "newView"; id: string; now: string }
	| { type: "done" }
	| { type: "cancel"; now: string }
	| { type: "move"; id: string; direction: -1 | 1; now: string }
	| { type: "resize"; id: string; size: WidgetSize; now: string }
	| { type: "hide"; id: string; now: string }
	| { type: "show"; id: string; now: string }
	| { type: "reset"; now: string }
	| { type: "rename"; name: string; now: string }
	| { type: "remove"; now: string }
	// What a send did (BR-F08-22): the answer to the views sent, or the views read after it failed
	// (`null` when that read failed too).
	| { type: "saved"; sent: readonly Sent[]; answer: LayoutWriteAnswer }
	| { type: "failed"; stored: readonly DashboardView[] | null };

/** The state when the page opens: the views of the read, normalized again as the client does on
 * load (BR-F08-20), and the view the cookie names, or Overview when it names none the user has
 * (BR-F08-27). */
export function initViews(
	views: readonly DashboardView[],
	wantedId: string | null,
): ViewsState {
	const held = screenViews(views);
	return {
		views: held,
		synced: syncedOf(views),
		selectedId: resolveViewId(held, wantedId),
		editing: false,
		snapshot: null,
		status: null,
		returnFocus: 0,
		barFocus: 0,
	};
}

const say = (
	state: ViewsState,
	text: string,
	kind: Status["kind"] = "change",
): Status => ({
	text,
	kind,
	count: (state.status?.count ?? 0) + 1,
});

/** The state when the view shown is gone: Overview shows and Customize ends, as Delete does. */
const leaveView = (state: ViewsState): ViewsState => ({
	...state,
	selectedId: OVERVIEW_ID,
	editing: false,
	snapshot: null,
	returnFocus: state.returnFocus + 1,
});

/** An edit applies to the selected view while Customize is open on it; elsewhere it does
 * nothing. */
function edit(state: ViewsState, now: string, change: Change | null): ViewsState {
	if (change === null) return state;
	return {
		...state,
		views: applyChange(state.views, state.selectedId, change, now),
		status: say(state, change.announcement),
	};
}

/** The widgets of the view being edited, `null` when nothing is. */
const editedWidgets = (state: ViewsState) =>
	state.editing ? viewOf(state.views, state.selectedId).widgets : null;

/** Shows a view. While Customize is open the pills are locked: it ends with Done or Cancel, so
 * a view is never left behind half edited (BR-F08-27, D-661). */
function selectView(state: ViewsState, id: string): ViewsState {
	if (state.editing) return state;
	return {
		...state,
		selectedId: resolveViewId(state.views, id),
		editing: false,
		snapshot: null,
		status: null,
	};
}

/** Customize edits the user's own view that is shown: Overview has none to edit, and New view
 * is how the user makes one (BR-F08-25). */
function startCustomize(state: ViewsState): ViewsState {
	if (state.editing || state.selectedId === OVERVIEW_ID) return state;
	const view = viewOf(state.views, state.selectedId);
	return {
		...state,
		editing: true,
		snapshot: { kind: "existing", name: view.name, widgets: view.widgets },
	};
}

/** Makes a copy of Overview and opens it in Customize; locked while Customize is open, like
 * the pills (D-661). */
function startNewView(state: ViewsState, id: string, now: string): ViewsState {
	if (state.editing) return state;
	const copy = makeCopy(state.views, id, now);
	if (!copy.ok) {
		return { ...state, status: say(state, copy.message, "refusal") };
	}
	return {
		...state,
		views: copy.views,
		selectedId: copy.id,
		editing: true,
		snapshot: { kind: "new" },
		status: say(state, copy.announcement, "notice"),
	};
}

/** Done keeps the changes and ends Customize. */
function finishCustomize(state: ViewsState): ViewsState {
	return {
		...state,
		editing: false,
		snapshot: null,
		status: null,
		returnFocus: state.returnFocus + 1,
	};
}

/** Cancel puts the view back as the snapshot has it, or discards a view New view made. */
function cancelCustomize(state: ViewsState, now: string): ViewsState {
	const { snapshot } = state;
	if (snapshot === null) return state;
	const closed = {
		editing: false,
		snapshot: null,
		returnFocus: state.returnFocus + 1,
	};
	if (snapshot.kind === "new") {
		// A view made by New view that is cancelled never was: it is deleted, and Overview shows.
		return {
			...state,
			...closed,
			views: deleteView(state.views, state.selectedId, now),
			selectedId: OVERVIEW_ID,
			status: say(state, DASHBOARD_MESSAGES.copyDiscarded, "notice"),
		};
	}
	const { name, widgets } = snapshot;
	const shown = viewOf(state.views, state.selectedId);
	if (shown.name === name && sameWidgets(shown.widgets, widgets)) {
		// With nothing changed it only closes: nothing was discarded to say so.
		return { ...state, ...closed };
	}
	return {
		...state,
		...closed,
		// The view goes back as a change of its own, so the save sends it, whatever it sent
		// while the user was editing (BR-F08-22).
		views: restoreView(state.views, state.selectedId, name, widgets, now),
		status: say(state, DASHBOARD_MESSAGES.discarded, "notice"),
	};
}

/** Hides a widget, or says why it cannot be hidden. */
function hideEdited(state: ViewsState, id: string, now: string): ViewsState {
	const widgets = editedWidgets(state);
	if (!widgets) return state;
	const result = hideWidget(widgets, id);
	if (result.ok) {
		return {
			...edit(state, now, result.change),
			barFocus: state.barFocus + 1,
		};
	}
	// A widget that is not visible gives no message, so nothing is announced for it.
	if (result.message === "") return state;
	return { ...state, status: say(state, result.message, "refusal") };
}

/** Renames the view being edited. */
function renameEdited(state: ViewsState, name: string, now: string): ViewsState {
	if (!state.editing) return state;
	return {
		...state,
		views: renameView(state.views, state.selectedId, name, now),
	};
}

/** Delete shows Overview and ends Customize (BR-F08-28). */
function removeEdited(state: ViewsState, now: string): ViewsState {
	if (!state.editing) return state;
	return {
		...state,
		views: deleteView(state.views, state.selectedId, now),
		selectedId: OVERVIEW_ID,
		editing: false,
		snapshot: null,
		status: null,
		returnFocus: state.returnFocus + 1,
	};
}

/** What a send's answer does to the screen (BR-F08-22). */
function applySaved(
	state: ViewsState,
	sent: readonly Sent[],
	answer: LayoutWriteAnswer,
): ViewsState {
	const settled = settleViews(state.views, state.synced, sent, answer);
	const next = { ...state, views: settled.views, synced: settled.synced };
	const shownGone = settled.dropped.some((each) => each.id === state.selectedId);
	const base = shownGone ? leaveView(next) : next;
	if (settled.dropped.some((each) => each.why === "limit")) {
		return {
			...base,
			status: say(state, DASHBOARD_MESSAGES.tooManyViews, "refusal"),
		};
	}
	if (!shownGone) return base;
	return {
		...base,
		status: say(state, DASHBOARD_MESSAGES.deletedElsewhere, "notice"),
	};
}

/** A send failed: the views read after it replace the screen's. */
function applyFailed(
	state: ViewsState,
	stored: readonly DashboardView[] | null,
): ViewsState {
	const status = say(state, DASHBOARD_MESSAGES.saveFailed, "refusal");
	// When the read after the failure failed too, the screen stays as it is.
	if (stored === null) return { ...state, status };
	const views = screenViews(stored);
	const next = { ...state, views, synced: syncedOf(stored), status };
	return resolveViewId(views, state.selectedId) === state.selectedId ?
			next
		:	leaveView(next);
}

export function viewsReducer(state: ViewsState, action: ViewsAction): ViewsState {
	switch (action.type) {
		case "select":
			return selectView(state, action.id);
		case "customize":
			return startCustomize(state);
		case "newView":
			return startNewView(state, action.id, action.now);
		case "done":
			return finishCustomize(state);
		case "cancel":
			return cancelCustomize(state, action.now);
		case "move": {
			const widgets = editedWidgets(state);
			return edit(
				state,
				action.now,
				widgets && moveWidget(widgets, action.id, action.direction),
			);
		}
		case "resize": {
			const widgets = editedWidgets(state);
			return edit(
				state,
				action.now,
				widgets && setWidgetSize(widgets, action.id, action.size),
			);
		}
		case "hide":
			return hideEdited(state, action.id, action.now);
		case "show": {
			const widgets = editedWidgets(state);
			return edit(
				state,
				action.now,
				widgets && showWidget(widgets, action.id),
			);
		}
		case "reset":
			return state.editing ? edit(state, action.now, resetWidgets()) : state;
		case "rename":
			return renameEdited(state, action.name, action.now);
		case "remove":
			return removeEdited(state, action.now);
		case "saved":
			return applySaved(state, action.sent, action.answer);
		case "failed":
			return applyFailed(state, action.stored);
	}
}
