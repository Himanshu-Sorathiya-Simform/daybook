import {
	COPY_NAME,
	copyOfOverview,
	type DashboardView,
	isOverview,
	MAX_OWN_VIEWS,
	normalizeWidgets,
	OVERVIEW_ID,
	overviewView,
	type WidgetEntry,
} from "@/lib/dashboard/views";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import type { Change } from "@/lib/dashboard/customize";

/** A view as the page holds it on screen: the saved view, and whether the user deleted it, so a
 * deletion is kept as a marker for the save to send (BR-F08-22). Overview is never one. */
export type ScreenView = DashboardView & { deleted: boolean };

/** What the page shows and edits: every view it holds, including deleted ones. */
export const liveViews = (views: readonly ScreenView[]) =>
	views.filter((view) => !view.deleted);

/** The views of a read, normalized again as the client does on load (BR-F08-20), as the page
 * holds them. */
export function screenViews(views: readonly DashboardView[]): ScreenView[] {
	return views.map((view) => ({
		...view,
		widgets: normalizeWidgets(view.widgets),
		deleted: false,
	}));
}

/** The view to show for an id (BR-F08-27): the user's own live view of that id, else Overview.
 * An id that is not one, such as a view deleted elsewhere or another user's, shows Overview. */
export function resolveViewId(
	views: readonly ScreenView[],
	wanted: string | null | undefined,
): string {
	const own = liveViews(views).some((view) => view.id === wanted);
	return own && wanted ? wanted : OVERVIEW_ID;
}

/** The pills (BR-F08-27): Overview first, then the user's own views in order of creation, which
 * their time-ordered ids give. */
export function pillsOf(
	views: readonly ScreenView[],
): { id: string; name: string }[] {
	const own = liveViews(views)
		.map(({ id, name }) => ({ id, name }))
		.sort((a, b) =>
			a.id < b.id ? -1
			: a.id > b.id ? 1
			: 0,
		);
	const { id, name } = overviewView();
	return [{ id, name }, ...own];
}

/** The view an id names, with its widgets: Overview from code, or the user's own. */
export function viewOf(
	views: readonly ScreenView[],
	id: string,
): { id: string; name: string; widgets: WidgetEntry[]; own: boolean } {
	const own = liveViews(views).find((view) => view.id === id);
	if (own) return { id, name: own.name, widgets: own.widgets, own: true };
	return { ...overviewView(), own: false };
}

/**
 * The name New view gives a view (BR-F08-25, D-662): "My view", or "My view 2", "My view 3" and
 * so on: the first the user's live views do not already have, so the pills tell the views
 * apart. The comparison ignores case. A name that is taken by a deleted view is free again.
 */
export function nextViewName(views: readonly ScreenView[]): string {
	const taken = new Set(liveViews(views).map((view) => view.name.toLowerCase()));
	if (!taken.has(COPY_NAME.toLowerCase())) return COPY_NAME;
	for (let number = 2; ; number++) {
		const name = `${COPY_NAME} ${number}`;
		if (!taken.has(name.toLowerCase())) return name;
	}
}

export type Customized =
	| { ok: true; views: ScreenView[]; id: string; announcement: string }
	| { ok: false; message: string };

/**
 * Customize on Overview (BR-F08-25): a copy named "My view" with a new id, at Overview's
 * widgets, which the page selects and starts editing, with the notice that it is a copy. With 5
 * live views of the user's own it is refused and changes nothing.
 */
export function makeCopy(
	views: readonly ScreenView[],
	id: string,
	changedAt: string,
): Customized {
	if (liveViews(views).length >= MAX_OWN_VIEWS) {
		return { ok: false, message: DASHBOARD_MESSAGES.tooManyViews };
	}
	return {
		ok: true,
		id,
		views: [
			...views,
			{
				...copyOfOverview(id, changedAt, nextViewName(views)),
				deleted: false,
			},
		],
		announcement: DASHBOARD_MESSAGES.copyNotice,
	};
}

/** Applies a Customize change to a view's widgets, marking the view changed (BR-F08-22). */
export function applyChange(
	views: readonly ScreenView[],
	id: string,
	change: Change,
	changedAt: string,
): ScreenView[] {
	return views.map((view) =>
		view.id === id && !view.deleted ?
			{ ...view, widgets: change.widgets, changedAt }
		:	view,
	);
}

/** Renames a view (BR-F08-28), marking it changed. */
export function renameView(
	views: readonly ScreenView[],
	id: string,
	name: string,
	changedAt: string,
): ScreenView[] {
	return views.map((view) =>
		view.id === id && !view.deleted ? { ...view, name, changedAt } : view,
	);
}

/** Deletes a view (BR-F08-28): it becomes a marker with the time of the deletion, so the save
 * can tell the server and a device that was offline cannot bring it back. Overview cannot be. */
export function deleteView(
	views: readonly ScreenView[],
	id: string,
	changedAt: string,
): ScreenView[] {
	if (isOverview(id)) return [...views];
	return views.map((view) =>
		view.id === id ? { ...view, deleted: true, changedAt } : view,
	);
}

/** Whether two widget lists are the same: the same widgets in the same order, sizes and hidden
 * flags. */
export function sameWidgets(
	a: readonly WidgetEntry[],
	b: readonly WidgetEntry[],
): boolean {
	return (
		a.length === b.length
		&& a.every(
			(entry, index) =>
				entry.id === b[index]?.id
				&& entry.size === b[index]?.size
				&& entry.hidden === b[index]?.hidden,
		)
	);
}

/** Puts a view's name and widgets back as they were (Cancel, BR-F08-25), as a change of its own
 * with the time of the cancel. */
export function restoreView(
	views: readonly ScreenView[],
	id: string,
	name: string,
	widgets: readonly WidgetEntry[],
	changedAt: string,
): ScreenView[] {
	return views.map((view) =>
		view.id === id && !view.deleted ?
			{
				...view,
				name,
				widgets: widgets.map((entry) => ({ ...entry })),
				changedAt,
			}
		:	view,
	);
}
