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
import type { LayoutWriteAnswer } from "@/lib/dashboard/answers";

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

/** What the page knows the server holds for each view it has: the `changedAt` of that version,
 * by view id (BR-F08-22). */
export type Synced = Readonly<Record<string, string>>;

/** The versions of the views a read returned, which the server holds. */
export function syncedOf(views: readonly DashboardView[]): Synced {
	return Object.fromEntries(views.map((view) => [view.id, view.changedAt]));
}

/**
 * The views to send (BR-F08-22): every view on screen, a deletion marker included, whose
 * `changedAt` is not the version the server is known to hold. The oldest change goes first, so
 * a deletion made before a new view frees its place before the new view is sent.
 */
export function pendingViews(
	views: readonly ScreenView[],
	synced: Synced,
): ScreenView[] {
	return views
		.filter((view) => synced[view.id] !== view.changedAt)
		.sort((a, b) =>
			a.changedAt < b.changedAt ? -1
			: a.changedAt > b.changedAt ? 1
			: a.id < b.id ? -1
			: a.id > b.id ? 1
			: 0,
		);
}

/** A view as `PUT /api/layout` takes it (BR-F08-23). */
export const writeOf = ({ id, name, widgets, changedAt, deleted }: ScreenView) => ({
	id,
	name,
	widgets,
	changedAt,
	deleted,
});

/** What a send carried for a view: its id and the `changedAt` it was sent with. */
export type Sent = { id: string; changedAt: string };

/** A view the answer took off the screen: because the server has a 6th and refused it, or
 * because it was deleted on another device (or is a deletion the user made, which the server
 * answers as stored). */
export type Dropped = { id: string; why: "limit" | "deleted" };

/**
 * What a send's answer does to the screen (BR-F08-22). A result applies to a view only while
 * its `changedAt` on screen is the one that was sent: a view the user changed meanwhile is left
 * as it is, and its newer change is sent next.
 * - `applied: true`: the server now holds the sent version; nothing changes on screen.
 * - `applied: false` and the view in the answer: a newer version is stored, and it replaces the
 *   view on screen.
 * - `applied: false` and the view not in the answer: it was deleted elsewhere, so it leaves.
 * - `reason: "limit"`: the view leaves.
 */
export function settleViews(
	views: readonly ScreenView[],
	synced: Synced,
	sent: readonly Sent[],
	answer: LayoutWriteAnswer,
): { views: ScreenView[]; synced: Synced; dropped: Dropped[] } {
	let held = [...views];
	const known: Record<string, string> = { ...synced };
	const dropped: Dropped[] = [];
	for (const each of sent) {
		const result = answer.results.find((entry) => entry.id === each.id);
		const shown = held.find((view) => view.id === each.id);
		if (!result || !shown) continue;
		if (result.applied) {
			known[each.id] = each.changedAt;
			continue;
		}
		if (shown.changedAt !== each.changedAt) continue;
		const stored = answer.views.find((view) => view.id === each.id);
		if (stored && result.reason !== "limit") {
			const [replacement] = screenViews([stored]);
			held = held.map((view) => (view.id === each.id ? replacement! : view));
			known[each.id] = stored.changedAt;
			continue;
		}
		held = held.filter((view) => view.id !== each.id);
		delete known[each.id];
		dropped.push({
			id: each.id,
			why: result.reason === "limit" ? "limit" : "deleted",
		});
	}
	return { views: held, synced: known, dropped };
}
