import { describe, expect, test } from "vitest";

import { defaultWidgets, type DashboardView } from "@/lib/dashboard/views";
import {
	applyChange,
	deleteView,
	liveViews,
	makeCopy,
	nextViewName,
	pillsOf,
	renameView,
	resolveViewId,
	restoreView,
	sameWidgets,
	screenViews,
	viewOf,
} from "../viewState";

const A = "0192f0c4-7a1e-7c3b-9d2a-000000000001";
const B = "0192f0c4-7a1e-7c3b-9d2a-000000000002";
const NOW = "2026-11-02T09:00:00.000Z";
const LATER = "2026-11-02T09:05:00.000Z";

const view = (
	id: string,
	name = "View",
	over: Partial<DashboardView> = {},
): DashboardView => ({
	id,
	name,
	widgets: defaultWidgets(),
	changedAt: NOW,
	...over,
});

describe("the views as the page holds them (BR-F08-20, BR-F08-22)", () => {
	test("each is normalized again on load and starts undeleted", () => {
		const [held] = screenViews([
			view(A, "A", {
				widgets: [
					{ id: "budgets", size: 5 as 2, hidden: false },
					{ id: "gone" as "recent", size: 3, hidden: false },
				],
			}),
		]);
		expect(held?.deleted).toBe(false);
		expect(held?.widgets).toHaveLength(8);
		expect(held?.widgets[0]).toEqual({ id: "budgets", size: 3, hidden: false });
		expect(held?.widgets.map((entry) => entry.id)).not.toContain("gone");
	});

	test("no views give none", () => {
		expect(screenViews([])).toEqual([]);
	});

	test("live views leave out deleted ones", () => {
		const views = deleteView(screenViews([view(A), view(B)]), A, LATER);
		expect(liveViews(views).map((each) => each.id)).toEqual([B]);
	});
});

describe("which view shows (BR-F08-27, AC-F08-35)", () => {
	const views = screenViews([view(A), view(B)]);

	test("an id of the user's own live view shows it", () => {
		expect(resolveViewId(views, A)).toBe(A);
	});

	test("overview shows Overview", () => {
		expect(resolveViewId(views, "overview")).toBe("overview");
	});

	test.each([[null], [undefined], [""], ["not-a-view"], ["OVERVIEW"]])(
		"%s shows Overview",
		(wanted) => {
			expect(resolveViewId(views, wanted)).toBe("overview");
		},
	);

	test("a deleted view's id shows Overview", () => {
		expect(resolveViewId(deleteView(views, A, LATER), A)).toBe("overview");
	});

	test("an id of another user's view shows Overview", () => {
		expect(resolveViewId(views, "0192f0c4-7a1e-7c3b-9d2a-0000000000ff")).toBe(
			"overview",
		);
	});
});

describe("the pills (BR-F08-27)", () => {
	test("are Overview, then the user's own views in order of creation, by id", () => {
		const pills = pillsOf(screenViews([view(B, "Second"), view(A, "First")]));
		expect(pills).toEqual([
			{ id: "overview", name: "Overview" },
			{ id: A, name: "First" },
			{ id: B, name: "Second" },
		]);
	});

	test("leave out deleted views", () => {
		const views = deleteView(screenViews([view(A), view(B)]), A, LATER);
		expect(pillsOf(views).map((pill) => pill.id)).toEqual(["overview", B]);
	});

	test("with no views of their own are Overview alone", () => {
		expect(pillsOf([])).toEqual([{ id: "overview", name: "Overview" }]);
	});
});

describe("the view an id names", () => {
	test("Overview is in code, at the defaults, and not the user's own", () => {
		const overview = viewOf([], "overview");
		expect(overview).toMatchObject({
			id: "overview",
			name: "Overview",
			own: false,
		});
		expect(overview.widgets).toEqual(defaultWidgets());
	});

	test("an own view has its own widgets", () => {
		const own = viewOf(screenViews([view(A, "Mine")]), A);
		expect(own).toMatchObject({ id: A, name: "Mine", own: true });
	});

	test("an unknown or deleted id is Overview", () => {
		expect(viewOf([], A).own).toBe(false);
		expect(viewOf(deleteView(screenViews([view(A)]), A, LATER), A).id).toBe(
			"overview",
		);
	});
});

describe("the name New view gives (BR-F08-25, D-662, AC-F08-35)", () => {
	test("is My view when the user has no view of that name", () => {
		expect(nextViewName([])).toBe("My view");
		expect(nextViewName(screenViews([view(A, "Budget watch")]))).toBe("My view");
	});

	test("is My view 2 when My view is taken, and My view 3 when both are", () => {
		expect(nextViewName(screenViews([view(A, "My view")]))).toBe("My view 2");
		expect(
			nextViewName(screenViews([view(A, "My view"), view(B, "My view 2")])),
		).toBe("My view 3");
	});

	test("takes the first free number, so a gap is filled", () => {
		expect(
			nextViewName(screenViews([view(A, "My view"), view(B, "My view 3")])),
		).toBe("My view 2");
		expect(nextViewName(screenViews([view(B, "My view 2")]))).toBe("My view");
	});

	test("ignores case, so a view the user renamed 'my VIEW' still counts", () => {
		expect(nextViewName(screenViews([view(A, "my VIEW")]))).toBe("My view 2");
	});

	test("a deleted view's name is free again", () => {
		const views = deleteView(screenViews([view(A, "My view")]), A, LATER);
		expect(nextViewName(views)).toBe("My view");
	});

	test("makeCopy uses it", () => {
		const made = makeCopy(screenViews([view(A, "My view")]), B, NOW);
		expect(made.ok && made.views.at(-1)?.name).toBe("My view 2");
	});
});

describe("Customize on Overview (BR-F08-25, AC-F08-35)", () => {
	test("makes a copy named My view at Overview's widgets, with the new id and time", () => {
		const made = makeCopy([], A, NOW);
		expect(made.ok).toBe(true);
		if (!made.ok) return;
		expect(made.id).toBe(A);
		expect(made.views).toEqual([
			{
				id: A,
				name: "My view",
				widgets: defaultWidgets(),
				changedAt: NOW,
				deleted: false,
			},
		]);
		expect(made.announcement).toBe(
			"Overview is ours, so you are editing your own copy of it.",
		);
	});

	test("keeps the views it already has", () => {
		const made = makeCopy(screenViews([view(A)]), B, NOW);
		expect(made.ok && made.views.map((each) => each.id)).toEqual([A, B]);
	});

	test("is refused at 5 live views of the user's own, and changes nothing", () => {
		const five = screenViews(
			[1, 2, 3, 4, 5].map((n) =>
				view(`0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`),
			),
		);
		expect(makeCopy(five, B, NOW)).toEqual({
			ok: false,
			message: "You can save up to 5 views of your own.",
		});
	});

	test("a deleted view does not count toward the 5", () => {
		const ids = [1, 2, 3, 4, 5].map(
			(n) => `0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`,
		);
		const five = deleteView(
			screenViews(ids.map((id) => view(id))),
			ids[0]!,
			LATER,
		);
		expect(makeCopy(five, B, NOW).ok).toBe(true);
	});

	test("4 live views still allow a fifth", () => {
		const four = screenViews(
			[1, 2, 3, 4].map((n) => view(`0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`)),
		);
		expect(makeCopy(four, B, NOW).ok).toBe(true);
	});
});

describe("editing a view (BR-F08-22)", () => {
	const change = { widgets: defaultWidgets().reverse(), announcement: "x" };

	test("applies the widgets and stamps the change time, to that view only", () => {
		const views = applyChange(screenViews([view(A), view(B)]), A, change, LATER);
		expect(views[0]).toMatchObject({
			changedAt: LATER,
			widgets: change.widgets,
		});
		expect(views[1]).toMatchObject({
			changedAt: NOW,
			widgets: defaultWidgets(),
		});
	});

	test("does nothing to a deleted view", () => {
		const gone = deleteView(screenViews([view(A)]), A, LATER);
		expect(applyChange(gone, A, change, "2026-11-03T00:00:00.000Z")).toEqual(
			gone,
		);
	});

	test("an id that is no view changes nothing", () => {
		const views = screenViews([view(A)]);
		expect(applyChange(views, B, change, LATER)).toEqual(views);
	});

	test("renaming sets the name and the change time", () => {
		const views = renameView(screenViews([view(A, "Old")]), A, "New", LATER);
		expect(views[0]).toMatchObject({ name: "New", changedAt: LATER });
	});

	test("renaming a deleted or unknown view changes nothing", () => {
		const gone = deleteView(screenViews([view(A)]), A, LATER);
		expect(renameView(gone, A, "New", "2026-11-03T00:00:00.000Z")).toEqual(gone);
		expect(renameView(gone, B, "New", LATER)).toEqual(gone);
	});

	test("deleting keeps a marker with the time of the deletion", () => {
		const views = deleteView(screenViews([view(A, "Keep me")]), A, LATER);
		expect(views).toHaveLength(1);
		expect(views[0]).toMatchObject({ id: A, deleted: true, changedAt: LATER });
	});

	test("Overview cannot be deleted", () => {
		const views = screenViews([view(A)]);
		expect(deleteView(views, "overview", LATER)).toEqual(views);
	});

	test("nothing changes its input", () => {
		const views = screenViews([view(A)]);
		const before = JSON.stringify(views);
		applyChange(views, A, change, LATER);
		renameView(views, A, "X", LATER);
		deleteView(views, A, LATER);
		makeCopy(views, B, LATER);
		expect(JSON.stringify(views)).toBe(before);
	});
});

describe("comparing widget lists (Cancel, BR-F08-25)", () => {
	test("the same widgets in the same order, sizes and visibility are the same", () => {
		expect(sameWidgets(defaultWidgets(), defaultWidgets())).toBe(true);
	});

	test("a different order is not", () => {
		const reversed = defaultWidgets().reverse();
		expect(sameWidgets(defaultWidgets(), reversed)).toBe(false);
	});

	test("a different size is not", () => {
		const resized = defaultWidgets().map((entry, index) =>
			index === 0 ? { ...entry, size: 6 as const } : entry,
		);
		expect(sameWidgets(defaultWidgets(), resized)).toBe(false);
	});

	test("a different visibility is not", () => {
		const hidden = defaultWidgets().map((entry, index) =>
			index === 3 ? { ...entry, hidden: true } : entry,
		);
		expect(sameWidgets(defaultWidgets(), hidden)).toBe(false);
	});

	test("a shorter or longer list is not", () => {
		expect(sameWidgets(defaultWidgets(), defaultWidgets().slice(1))).toBe(false);
		expect(sameWidgets(defaultWidgets().slice(1), defaultWidgets())).toBe(false);
	});

	test("a list that is the start of the other is not the same", () => {
		expect(sameWidgets(defaultWidgets().slice(0, 3), defaultWidgets())).toBe(
			false,
		);
		expect(sameWidgets(defaultWidgets(), defaultWidgets().slice(0, 3))).toBe(
			false,
		);
	});

	test("two empty lists are", () => {
		expect(sameWidgets([], [])).toBe(true);
	});
});

describe("putting a view back (Cancel, BR-F08-25)", () => {
	test("sets the name and widgets as copies, and the change time", () => {
		const widgets = defaultWidgets();
		const views = restoreView(
			screenViews([view(A, "Changed")]),
			A,
			"Original",
			widgets,
			LATER,
		);
		expect(views[0]).toMatchObject({ name: "Original", changedAt: LATER });
		expect(views[0]?.widgets).toEqual(widgets);
		expect(views[0]?.widgets[0]).not.toBe(widgets[0]);
	});

	test("changes no other view, and no deleted one", () => {
		const gone = deleteView(screenViews([view(A), view(B)]), A, LATER);
		const views = restoreView(
			gone,
			A,
			"X",
			defaultWidgets(),
			"2026-11-03T00:00:00.000Z",
		);
		expect(views).toEqual(gone);
		const both = screenViews([view(A), view(B)]);
		expect(restoreView(both, A, "X", defaultWidgets(), LATER)[1]).toEqual(
			both[1],
		);
	});
});
