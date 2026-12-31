import { describe, expect, test } from "vitest";

import {
	defaultWidgets,
	type DashboardView,
	type WidgetEntry,
} from "@/lib/dashboard/views";
import {
	initViews,
	viewsReducer,
	type ViewsAction,
	type ViewsState,
} from "../viewsReducer";

const A = "0192f0c4-7a1e-7c3b-9d2a-000000000001";
const B = "0192f0c4-7a1e-7c3b-9d2a-000000000002";
const T1 = "2026-11-02T09:00:00.000Z";
const T2 = "2026-11-02T09:05:00.000Z";

const own = (id = A, widgets: WidgetEntry[] = defaultWidgets()): DashboardView => ({
	id,
	name: "Budget watch",
	widgets,
	changedAt: T1,
});

const run = (state: ViewsState, ...actions: ViewsAction[]) =>
	actions.reduce(viewsReducer, state);

/** A state with the user's view open in Customize. */
const editing = (widgets?: WidgetEntry[]) =>
	run(initViews([own(A, widgets)], A), { type: "customize" });

const current = (state: ViewsState) =>
	state.views.find((view) => view.id === state.selectedId)!;
const ids = (widgets: readonly WidgetEntry[]) =>
	widgets.filter((entry) => !entry.hidden).map((entry) => entry.id);

describe("opening the page (BR-F08-27, AC-F08-35)", () => {
	test("shows the view the cookie names", () => {
		expect(initViews([own()], A).selectedId).toBe(A);
	});

	test("shows Overview for a cookie that names none of the user's views", () => {
		expect(initViews([own()], B).selectedId).toBe("overview");
		expect(initViews([own()], null).selectedId).toBe("overview");
		expect(initViews([], A).selectedId).toBe("overview");
	});

	test("starts with Customize closed, nothing said and no focus to return", () => {
		expect(initViews([own()], A)).toMatchObject({
			editing: false,
			status: null,
			returnFocus: 0,
		});
	});
});

describe("choosing a pill (BR-F08-27, D-661)", () => {
	test("shows the view", () => {
		const state = run(initViews([own()], null), { type: "select", id: A });
		expect(state).toMatchObject({ selectedId: A, editing: false });
	});

	test("an id the user does not have shows Overview", () => {
		expect(
			run(initViews([own()], A), {
				type: "select",
				id: "0192f0c4-7a1e-7c3b-9d2a-0000000000ff",
			}).selectedId,
		).toBe("overview");
	});

	test("clears what was last said", () => {
		const said = run(
			editing(),
			{ type: "hide", id: "recent", now: T2 },
			{ type: "done" },
		);
		expect(run(said, { type: "select", id: "overview" }).status).toBeNull();
	});

	test("while Customize is open it does nothing: the view leaves with Done or Cancel", () => {
		const state = editing();
		expect(run(state, { type: "select", id: "overview" })).toBe(state);
	});

	test("a view with edits is never left behind half edited by a press on a pill", () => {
		const state = run(
			editing(),
			{ type: "hide", id: "recent", now: T2 },
			{ type: "select", id: "overview" },
		);
		expect(state.selectedId).toBe(A);
		expect(state.editing).toBe(true);
	});
});

describe("Customize (BR-F08-25, AC-F08-35)", () => {
	test("on an own view opens it, says nothing, and keeps how the view was for Cancel", () => {
		const state = run(initViews([own()], A), { type: "customize" });
		expect(state).toMatchObject({ selectedId: A, editing: true, status: null });
		expect(state.views).toHaveLength(1);
		expect(state.snapshot).toEqual({
			kind: "existing",
			name: "Budget watch",
			widgets: defaultWidgets(),
		});
	});

	test("on Overview does nothing: Overview has nothing to edit, and New view makes a view", () => {
		const before = initViews([own()], null);
		expect(run(before, { type: "customize" })).toBe(before);
	});

	test("while open, it does nothing again", () => {
		const state = editing();
		expect(run(state, { type: "customize" })).toBe(state);
	});

	test("at 5 views of the user's own, on one of them, it still opens", () => {
		const five = [1, 2, 3, 4, 5].map((n) =>
			own(`0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`),
		);
		const state = run(initViews(five, five[0]!.id), { type: "customize" });
		expect(state.editing).toBe(true);
	});

	test("Done ends it, clears the line and the snapshot, and asks for focus to return", () => {
		const state = run(editing(), { type: "done" });
		expect(state).toMatchObject({
			editing: false,
			snapshot: null,
			status: null,
			returnFocus: 1,
		});
	});
});

describe("New view (BR-F08-25, AC-F08-35)", () => {
	test("makes the copy My view, selects it, opens it, and says it is a copy", () => {
		const state = run(initViews([], null), {
			type: "newView",
			id: A,
			now: T1,
		});
		expect(state.selectedId).toBe(A);
		expect(state.editing).toBe(true);
		expect(current(state)).toMatchObject({
			name: "My view",
			changedAt: T1,
			deleted: false,
		});
		expect(state.status).toMatchObject({
			text: "Overview is ours, so you are editing your own copy of it.",
			kind: "notice",
		});
		expect(state.snapshot).toEqual({ kind: "new" });
	});

	test("from one of the user's own views too: it starts from Overview's widgets", () => {
		const changed = defaultWidgets().map((entry) => ({
			...entry,
			hidden: entry.id === "goals",
		}));
		const state = run(initViews([own(A, changed)], A), {
			type: "newView",
			id: B,
			now: T2,
		});
		expect(state.selectedId).toBe(B);
		expect(current(state).widgets).toEqual(defaultWidgets());
		expect(state.views).toHaveLength(2);
	});

	test("at 5 views of the user's own it is refused and opens nothing", () => {
		const five = [1, 2, 3, 4, 5].map((n) =>
			own(`0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`),
		);
		const state = run(initViews(five, null), {
			type: "newView",
			id: B,
			now: T2,
		});
		expect(state.editing).toBe(false);
		expect(state.selectedId).toBe("overview");
		expect(state.views).toHaveLength(5);
		expect(state.status).toMatchObject({
			text: "You can save up to 5 views of your own.",
			kind: "refusal",
		});
	});

	test("while Customize is open it does nothing, so editing is never left half done", () => {
		const state = editing();
		expect(run(state, { type: "newView", id: B, now: T2 })).toBe(state);
	});

	test("names the views apart: My view, My view 2, My view 3", () => {
		const state = run(
			initViews([], null),
			{ type: "newView", id: A, now: T1 },
			{ type: "done" },
			{ type: "newView", id: B, now: T1 },
			{ type: "done" },
			{ type: "newView", id: "0192f0c4-7a1e-7c3b-9d2a-0000000000c3", now: T2 },
		);
		expect(state.views.map((view) => view.name)).toEqual([
			"My view",
			"My view 2",
			"My view 3",
		]);
	});

	test("a deleted view does not count toward the 5", () => {
		const five = [1, 2, 3, 4, 5].map((n) =>
			own(`0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`),
		);
		const state = run(
			initViews(five, five[0]!.id),
			{ type: "customize" },
			{ type: "remove", now: T1 },
			{ type: "newView", id: B, now: T2 },
		);
		expect(state.selectedId).toBe(B);
	});
});

describe("Cancel (BR-F08-25, AC-F08-35)", () => {
	test("puts the view's widgets back as they were when Customize opened, as a change of its own", () => {
		const state = run(
			editing(),
			{ type: "move", id: "budgets", direction: -1, now: T2 },
			{ type: "resize", id: "goals", size: 6, now: T2 },
			{ type: "hide", id: "recent", now: T2 },
			{ type: "cancel", now: "2026-11-02T09:10:00.000Z" },
		);
		expect(current(state).widgets).toEqual(defaultWidgets());
		expect(current(state).changedAt).toBe("2026-11-02T09:10:00.000Z");
		expect(state).toMatchObject({
			editing: false,
			snapshot: null,
			selectedId: A,
			returnFocus: 1,
		});
		expect(state.status).toMatchObject({
			text: "Changes discarded.",
			kind: "notice",
		});
	});

	test("puts the name back too", () => {
		const state = run(
			editing(),
			{ type: "rename", name: "Weekly", now: T2 },
			{ type: "cancel", now: T2 },
		);
		expect(current(state).name).toBe("Budget watch");
	});

	test("undoes a Reset to default, and an add back after a hide", () => {
		const start = defaultWidgets().map((entry) => ({
			...entry,
			size: 6 as const,
		}));
		const state = run(
			editing(start),
			{ type: "reset", now: T2 },
			{ type: "cancel", now: T2 },
		);
		expect(current(state).widgets).toEqual(start);
		const hidden = run(
			editing(),
			{ type: "hide", id: "recent", now: T2 },
			{ type: "show", id: "recent", now: T2 },
			{ type: "cancel", now: T2 },
		);
		expect(current(hidden).widgets).toEqual(defaultWidgets());
	});

	test("with nothing changed it only closes, and leaves the view's change time alone", () => {
		const state = run(editing(), {
			type: "cancel",
			now: "2026-11-02T09:10:00.000Z",
		});
		expect(current(state).changedAt).toBe(T1);
		expect(state.editing).toBe(false);
	});

	test('with nothing changed it says nothing: no "Changes discarded."', () => {
		const before = editing();
		const state = viewsReducer(before, {
			type: "cancel",
			now: "2026-11-02T09:10:00.000Z",
		});
		expect(state.status).toBe(before.status);
		expect(state.status?.text).not.toBe("Changes discarded.");
	});

	test("a change and its undo is nothing changed", () => {
		const state = run(
			editing(),
			{ type: "move", id: "budgets", direction: -1, now: T2 },
			{ type: "move", id: "budgets", direction: 1, now: T2 },
			{ type: "cancel", now: "2026-11-02T09:10:00.000Z" },
		);
		expect(current(state).changedAt).toBe(T2);
		expect(current(state).widgets).toEqual(defaultWidgets());
		// The last thing said was the undo's move, not a discard.
		expect(state.status?.text).not.toBe("Changes discarded.");
	});

	test("on a view made by New view discards the view and shows Overview", () => {
		const state = run(
			initViews([], null),
			{ type: "newView", id: A, now: T1 },
			{ type: "hide", id: "recent", now: T1 },
			{ type: "cancel", now: T2 },
		);
		expect(state.selectedId).toBe("overview");
		expect(state.views[0]).toMatchObject({
			id: A,
			deleted: true,
			changedAt: T2,
		});
		expect(state).toMatchObject({
			editing: false,
			snapshot: null,
			returnFocus: 1,
		});
		expect(state.status).toMatchObject({
			text: "New view discarded.",
			kind: "notice",
		});
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "cancel", now: T2 })).toBe(state);
	});

	test("leaves other views alone", () => {
		const state = run(
			initViews([own(A), own(B)], A),
			{ type: "customize" },
			{ type: "hide", id: "recent", now: T2 },
			{ type: "cancel", now: T2 },
		);
		expect(state.views.find((view) => view.id === B)).toMatchObject({
			changedAt: T1,
		});
	});
});

describe("moving a widget (BR-F08-25)", () => {
	test("swaps it with its visible neighbor, stamps the view and announces the position", () => {
		const state = run(editing(), {
			type: "move",
			id: "budgets",
			direction: -1,
			now: T2,
		});
		expect(ids(current(state).widgets).slice(0, 2)).toEqual([
			"budgets",
			"recent",
		]);
		expect(current(state).changedAt).toBe(T2);
		expect(state.status).toMatchObject({
			text: "Budgets moved to position 1 of 8.",
			kind: "change",
		});
	});

	test("at the end of the row it does nothing, and says nothing", () => {
		const before = editing();
		const after = run(before, {
			type: "move",
			id: "recent",
			direction: -1,
			now: T2,
		});
		expect(after).toBe(before);
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(
			run(state, { type: "move", id: "budgets", direction: -1, now: T2 }),
		).toBe(state);
	});

	test("hidden widgets are skipped over", () => {
		const widgets = defaultWidgets().map((entry) =>
			entry.id === "budgets" ? { ...entry, hidden: true } : entry,
		);
		const state = run(editing(widgets), {
			type: "move",
			id: "categories",
			direction: -1,
			now: T2,
		});
		expect(ids(current(state).widgets).slice(0, 2)).toEqual([
			"categories",
			"recent",
		]);
	});
});

describe("sizing a widget (BR-F08-25)", () => {
	test("sets the size, stamps the view and announces it", () => {
		const state = run(editing(), {
			type: "resize",
			id: "budgets",
			size: 4,
			now: T2,
		});
		expect(
			current(state).widgets.find((entry) => entry.id === "budgets")?.size,
		).toBe(4);
		expect(current(state).changedAt).toBe(T2);
		expect(state.status?.text).toBe("Budgets is now ⅔ width.");
	});

	test("the full width reads Full width", () => {
		const state = run(editing(), {
			type: "resize",
			id: "budgets",
			size: 6,
			now: T2,
		});
		expect(state.status?.text).toBe("Budgets is now Full width.");
	});

	test("the size it already has changes nothing and says nothing", () => {
		const before = editing();
		expect(
			run(before, { type: "resize", id: "budgets", size: 3, now: T2 }),
		).toBe(before);
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "resize", id: "budgets", size: 6, now: T2 })).toBe(
			state,
		);
	});
});

describe("hiding and adding back (BR-F08-24, BR-F08-25)", () => {
	test("hides a widget and announces it", () => {
		const state = run(editing(), { type: "hide", id: "recent", now: T2 });
		expect(ids(current(state).widgets)).not.toContain("recent");
		expect(state.status).toMatchObject({
			text: "Recent Transactions hidden.",
			kind: "change",
		});
		expect(current(state).changedAt).toBe(T2);
	});

	test("hiding a widget asks for focus on the bar's title, since its own button is gone (D-669)", () => {
		const before = editing();
		const state = run(before, { type: "hide", id: "recent", now: T2 });
		expect(state.barFocus).toBe(before.barFocus + 1);
	});

	test("a refused hide, an unknown one, a move and a resize do not ask for it", () => {
		const one = defaultWidgets().map((entry) => ({
			...entry,
			hidden: entry.id !== "goals",
		}));
		const before = editing(one);
		expect(run(before, { type: "hide", id: "goals", now: T2 }).barFocus).toBe(
			before.barFocus,
		);
		const moved = run(
			editing(),
			{ type: "move", id: "budgets", direction: -1, now: T2 },
			{ type: "resize", id: "budgets", size: 6, now: T2 },
		);
		expect(moved.barFocus).toBe(0);
	});

	test("hiding the last visible widget is refused with the message, and nothing changes", () => {
		const one = defaultWidgets().map((entry) => ({
			...entry,
			hidden: entry.id !== "goals",
		}));
		const state = run(editing(one), { type: "hide", id: "goals", now: T2 });
		expect(ids(current(state).widgets)).toEqual(["goals"]);
		expect(current(state).changedAt).toBe(T1);
		expect(state.status).toMatchObject({
			text: "Keep at least one widget on your dashboard.",
			kind: "refusal",
		});
	});

	test("hiding a widget that is already hidden says nothing", () => {
		const widgets = defaultWidgets().map((entry) =>
			entry.id === "goals" ? { ...entry, hidden: true } : entry,
		);
		const before = editing(widgets);
		expect(run(before, { type: "hide", id: "goals", now: T2 })).toBe(before);
	});

	test("showing adds the widget back at the end, visible, and announces it", () => {
		const hidden = run(editing(), { type: "hide", id: "recent", now: T2 });
		const shown = run(hidden, { type: "show", id: "recent", now: T2 });
		expect(ids(current(shown).widgets).at(-1)).toBe("recent");
		expect(shown.status?.text).toBe("Recent Transactions added.");
	});

	test("showing a widget that is not hidden changes nothing", () => {
		const before = editing();
		expect(run(before, { type: "show", id: "recent", now: T2 })).toBe(before);
	});

	test("outside Customize neither does anything", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "hide", id: "recent", now: T2 })).toBe(state);
		expect(run(state, { type: "show", id: "recent", now: T2 })).toBe(state);
	});

	test("every message counts, so the same words twice are read twice", () => {
		const one = defaultWidgets().map((entry) => ({
			...entry,
			hidden: entry.id !== "goals",
		}));
		const first = run(editing(one), { type: "hide", id: "goals", now: T2 });
		const second = run(first, { type: "hide", id: "goals", now: T2 });
		expect(second.status?.text).toBe(first.status?.text);
		expect(second.status!.count).toBeGreaterThan(first.status!.count);
	});
});

describe("Reset to default (BR-F08-21)", () => {
	test("sets Overview's widgets, keeps the name, stamps the view and announces it", () => {
		const widgets = defaultWidgets().map((entry) => ({
			...entry,
			size: 6 as const,
			hidden: entry.id === "goals",
		}));
		const state = run(editing(widgets), { type: "reset", now: T2 });
		expect(current(state).widgets).toEqual(defaultWidgets());
		expect(current(state).name).toBe("Budget watch");
		expect(current(state).changedAt).toBe(T2);
		expect(state.status?.text).toBe("Reset to the default layout.");
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "reset", now: T2 })).toBe(state);
	});
});

describe("Rename (BR-F08-28)", () => {
	test("sets the name and stamps the view", () => {
		const state = run(editing(), { type: "rename", name: "Weekly", now: T2 });
		expect(current(state)).toMatchObject({ name: "Weekly", changedAt: T2 });
		expect(state.editing).toBe(true);
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "rename", name: "Weekly", now: T2 })).toBe(state);
	});
});

describe("Delete (BR-F08-28)", () => {
	test("keeps a marker, shows Overview, ends Customize and asks for focus to return", () => {
		const state = run(editing(), { type: "remove", now: T2 });
		const marker = state.views.find((view) => view.id === A)!;
		expect(marker).toMatchObject({ deleted: true, changedAt: T2 });
		expect(state).toMatchObject({
			selectedId: "overview",
			editing: false,
			status: null,
			returnFocus: 1,
		});
	});

	test("outside Customize it does nothing", () => {
		const state = initViews([own()], A);
		expect(run(state, { type: "remove", now: T2 })).toBe(state);
	});

	test("the deleted view's pill is gone but another view stays", () => {
		const state = run(
			initViews([own(A), own(B)], A),
			{ type: "customize" },
			{ type: "remove", now: T2 },
		);
		expect(
			state.views.filter((view) => !view.deleted).map((view) => view.id),
		).toEqual([B]);
	});
});

// AC-F08-20, AC-F08-37
describe("an answer to a send (BR-F08-22, D-666, AC-F08-20)", () => {
	const SENT = [{ id: A, changedAt: T1 }];
	const answer = (
		results: { id: string; applied: boolean; reason?: "limit" }[],
		views: DashboardView[] = [],
	) => ({ results, views });
	const edited = () =>
		run(editing(), {
			type: "hide",
			id: "recent",
			now: T2,
		});

	test("starts knowing the versions it was given", () => {
		expect(initViews([own()], A).synced).toEqual({ [A]: T1 });
	});

	test("an edit makes the view pending, an answer that applied it makes it not", () => {
		const state = edited();
		expect(state.synced).toEqual({ [A]: T1 });
		const saved = viewsReducer(state, {
			type: "saved",
			sent: [{ id: A, changedAt: T2 }],
			answer: answer([{ id: A, applied: true }]),
		});
		expect(saved.synced).toEqual({ [A]: T2 });
		expect(saved.status).toEqual(state.status);
		expect(saved.editing).toBe(true);
	});

	test("a stored view that replaces the one being edited changes it under the editor", () => {
		const stored = {
			...own(A),
			name: "Other tab",
			changedAt: "2026-11-02T09:09:00.000Z",
		};
		const state = viewsReducer(edited(), {
			type: "saved",
			sent: [{ id: A, changedAt: T2 }],
			answer: answer([{ id: A, applied: false }], [stored]),
		});
		expect(current(state)).toMatchObject({ name: "Other tab" });
		expect(state.editing).toBe(true);
		expect(state.selectedId).toBe(A);
	});

	test("a view deleted elsewhere that is shown: Overview shows, Customize ends, a notice and focus go back", () => {
		const before = edited();
		const state = viewsReducer(before, {
			type: "saved",
			sent: [{ id: A, changedAt: T2 }],
			answer: answer([{ id: A, applied: false }]),
		});
		expect(state.views).toEqual([]);
		expect(state.selectedId).toBe("overview");
		expect(state.editing).toBe(false);
		expect(state.snapshot).toBeNull();
		expect(state.returnFocus).toBe(before.returnFocus + 1);
		expect(state.status).toMatchObject({
			text: "This view was deleted on another device.",
			kind: "notice",
		});
	});

	test("a view deleted elsewhere that is not shown leaves quietly", () => {
		const base = run(initViews([own(A), own(B)], A), {
			type: "select",
			id: B,
		});
		const state = viewsReducer(
			{
				...base,
				views: base.views.map((each) =>
					each.id === A ? { ...each, changedAt: T2 } : each,
				),
			},
			{
				type: "saved",
				sent: [{ id: A, changedAt: T2 }],
				answer: answer([{ id: A, applied: false }], [own(B)]),
			},
		);
		expect(state.views.map((each) => each.id)).toEqual([B]);
		expect(state.selectedId).toBe(B);
		expect(state.status).toBeNull();
		expect(state.returnFocus).toBe(0);
	});

	test("a deletion the user made that the server answers needs no notice or focus move", () => {
		const removed = run(editing(), { type: "remove", now: T2 });
		const state = viewsReducer(removed, {
			type: "saved",
			sent: [{ id: A, changedAt: T2 }],
			answer: answer([{ id: A, applied: false }]),
		});
		expect(state.views).toEqual([]);
		expect(state.status).toEqual(removed.status);
		expect(state.returnFocus).toBe(removed.returnFocus);
	});

	test("the limit takes the view off and says why, as a refusal", () => {
		const base = run(initViews([], null), {
			type: "newView",
			id: A,
			now: T1,
		});
		const state = viewsReducer(base, {
			type: "saved",
			sent: [{ id: A, changedAt: T1 }],
			answer: answer([{ id: A, applied: false, reason: "limit" }]),
		});
		expect(state.views).toEqual([]);
		expect(state.selectedId).toBe("overview");
		expect(state.editing).toBe(false);
		expect(state.snapshot).toBeNull();
		expect(state.status).toMatchObject({
			text: "You can save up to 5 views of your own.",
			kind: "refusal",
		});
		expect(state.status!.count).toBeGreaterThan(base.status!.count);
	});

	test("an answer for a view changed since changes nothing on screen", () => {
		const state = edited();
		const after = viewsReducer(state, {
			type: "saved",
			sent: SENT,
			answer: answer([{ id: A, applied: false }]),
		});
		expect(after.views).toEqual(state.views);
		expect(after.status).toEqual(state.status);
	});
});

// AC-F08-20, AC-F08-37
describe("a failed send (BR-F08-22, AC-F08-20)", () => {
	const stored = { ...own(A), name: "Server's", changedAt: T2 };
	const edited = () => run(editing(), { type: "hide", id: "recent", now: T2 });

	test("shows the views read again, knows them as the server's, and says it failed as an error", () => {
		const before = edited();
		const state = viewsReducer(before, { type: "failed", stored: [stored] });
		expect(current(state)).toMatchObject({ name: "Server's", deleted: false });
		expect(state.synced).toEqual({ [A]: T2 });
		expect(state.status).toMatchObject({
			text: "Your dashboard layout couldn't be saved.",
			kind: "refusal",
		});
		expect(state.status!.count).toBeGreaterThan(before.status!.count);
	});

	test("a view the server no longer has: Overview shows and Customize ends", () => {
		const before = edited();
		const state = viewsReducer(before, { type: "failed", stored: [] });
		expect(state.views).toEqual([]);
		expect(state.selectedId).toBe("overview");
		expect(state.editing).toBe(false);
		expect(state.snapshot).toBeNull();
		expect(state.returnFocus).toBe(before.returnFocus + 1);
	});

	test("a view that is still there stays shown and keeps Customize open", () => {
		const state = viewsReducer(edited(), { type: "failed", stored: [stored] });
		expect(state.selectedId).toBe(A);
		expect(state.editing).toBe(true);
		expect(state.snapshot).not.toBeNull();
		expect(state.returnFocus).toBe(0);
	});

	test("views the user made that the server lacks are dropped with the rest", () => {
		const state = viewsReducer(
			run(initViews([own(A)], A), { type: "newView", id: B, now: T2 }),
			{ type: "failed", stored: [own(A)] },
		);
		expect(state.views.map((each) => each.id)).toEqual([A]);
		expect(state.selectedId).toBe("overview");
		expect(state.editing).toBe(false);
	});

	test("with the read failing too, the screen and what is known stay and only the toast shows", () => {
		const before = edited();
		const state = viewsReducer(before, { type: "failed", stored: null });
		expect(state.views).toEqual(before.views);
		expect(state.synced).toEqual(before.synced);
		expect(state.editing).toBe(true);
		expect(state.status).toMatchObject({
			text: "Your dashboard layout couldn't be saved.",
			kind: "refusal",
		});
	});
});

describe("what the page knows of the server's views stays with every way out", () => {
	const synced = { [A]: T1 };

	test("Cancel on a new view", () => {
		const state = run(
			initViews([own()], null),
			{ type: "newView", id: B, now: T1 },
			{ type: "cancel", now: T2 },
		);
		expect(state.synced).toMatchObject(synced);
		expect(state.barFocus).toEqual(expect.any(Number));
	});

	test("Delete", () => {
		const state = run(editing(), { type: "remove", now: T2 });
		expect(state.synced).toMatchObject(synced);
		expect(state.barFocus).toEqual(expect.any(Number));
	});
});
