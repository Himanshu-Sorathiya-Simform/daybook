import { act, render, renderHook, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Toaster } from "@/components/feedback/Toaster";
import { DASHBOARD_VIEW_COOKIE } from "@/lib/device-cookies";
import { isUuidV7 } from "@/lib/ids";
import { defaultWidgets } from "@/lib/dashboard/views";
import { layoutAnswer } from "../../lib/__tests__/fixtures";
import { useDashboardViews } from "../useDashboardViews";

const VIEW = layoutAnswer().views[0]!;
const NOW = new Date("2026-11-02T06:30:00.000Z");
const LATER = "2026-11-02T06:31:00.000Z";

const cookie = () =>
	document.cookie
		.split("; ")
		.find((entry) => entry.startsWith(`${DASHBOARD_VIEW_COOKIE}=`))
		?.split("=")[1];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
});
afterEach(() => {
	toast.dismiss();
	vi.useRealTimers();
	document.cookie = `${DASHBOARD_VIEW_COOKIE}=; Max-Age=0; Path=/`;
});

const open = (viewId: string | null = null, views = [VIEW]) =>
	renderHook(() => useDashboardViews({ views, viewId }));

describe("the view shown and its cookie (BR-F08-27, D-637, AC-F08-35)", () => {
	test("shows the view the cookie named, and writes it back", () => {
		const { result } = open(VIEW.id);
		expect(result.current.selectedId).toBe(VIEW.id);
		expect(result.current.current.name).toBe("Budget watch");
		expect(cookie()).toBe(VIEW.id);
	});

	test("falls back to Overview for an id it does not have, and rewrites the cookie", () => {
		document.cookie = `${DASHBOARD_VIEW_COOKIE}=gone-view; Path=/`;
		const { result } = open("gone-view");
		expect(result.current.selectedId).toBe("overview");
		expect(cookie()).toBe("overview");
	});

	test("with no cookie shows Overview and writes overview", () => {
		const { result } = open(null);
		expect(result.current.current.id).toBe("overview");
		expect(cookie()).toBe("overview");
	});

	test("choosing a pill shows that view and writes its id", () => {
		const { result } = open(null);
		act(() => result.current.select(VIEW.id));
		expect(result.current.selectedId).toBe(VIEW.id);
		expect(cookie()).toBe(VIEW.id);
		act(() => result.current.select("overview"));
		expect(cookie()).toBe("overview");
	});

	test("the pills are Overview and the user's views", () => {
		const { result } = open(null);
		expect(result.current.pills.map((pill) => pill.name)).toEqual([
			"Overview",
			"Budget watch",
		]);
	});

	test("the view's widgets are the normalized ones of the read", () => {
		const { result } = open(VIEW.id);
		expect(
			result.current.current.widgets.find((entry) => entry.id === "budgets")
				?.size,
		).toBe(4);
	});
});

describe("Customize (BR-F08-25)", () => {
	test("on Overview does nothing: New view is how a view is made", () => {
		const { result } = open(null, []);
		act(() => result.current.customize());
		expect(result.current.editing).toBe(false);
		expect(result.current.views).toEqual([]);
	});

	test("New view makes a copy with a UUIDv7 id stamped now, and opens it", () => {
		const { result } = open(null, []);
		act(() => result.current.newView());
		const id = result.current.selectedId;
		expect(isUuidV7(id)).toBe(true);
		expect(result.current.editing).toBe(true);
		expect(result.current.current).toMatchObject({
			name: "My view",
			own: true,
		});
		expect(result.current.views[0]?.changedAt).toBe(NOW.toISOString());
		expect(cookie()).toBe(id);
	});

	test("every call makes its own id", () => {
		const first = open(null, []);
		act(() => first.result.current.newView());
		const second = open(null, []);
		act(() => second.result.current.newView());
		expect(first.result.current.selectedId).not.toBe(
			second.result.current.selectedId,
		);
	});

	test("lists the hidden widgets only while editing", () => {
		const { result } = open(VIEW.id);
		expect(result.current.hidden).toEqual([]);
		act(() => result.current.customize());
		expect(result.current.hidden.map((entry) => entry.id)).toEqual([
			"investments",
		]);
		act(() => result.current.done());
		expect(result.current.hidden).toEqual([]);
	});

	test("Cancel puts the view back, closes it and asks for focus to return", () => {
		const { result } = open(VIEW.id);
		act(() => result.current.customize());
		act(() => result.current.hide("recent"));
		act(() => result.current.cancel());
		expect(result.current.editing).toBe(false);
		expect(
			result.current.current.widgets.find((entry) => entry.id === "recent")
				?.hidden,
		).toBe(false);
		expect(result.current.returnFocus).toBe(1);
		expect(result.current.status?.text).toBe("Changes discarded.");
	});

	test("Cancel on a view New view made discards it and shows Overview, with the cookie", () => {
		const { result } = open(null, []);
		act(() => result.current.newView());
		act(() => result.current.cancel());
		expect(result.current.selectedId).toBe("overview");
		expect(result.current.pills).toHaveLength(1);
		expect(cookie()).toBe("overview");
		expect(result.current.status?.text).toBe("New view discarded.");
	});

	test("Done closes it and asks for focus to return", () => {
		const { result } = open(VIEW.id);
		act(() => result.current.customize());
		act(() => result.current.done());
		expect(result.current.editing).toBe(false);
		expect(result.current.returnFocus).toBe(1);
	});
});

describe("edits stamp the change time and announce (BR-F08-22, BR-F08-25)", () => {
	const editing = () => {
		const hook = open(VIEW.id);
		act(() => hook.result.current.customize());
		vi.setSystemTime(new Date(LATER));
		return hook;
	};
	const stamp = (hook: ReturnType<typeof editing>) =>
		hook.result.current.views.find((view) => view.id === VIEW.id)?.changedAt;

	test("move", () => {
		const hook = editing();
		act(() => hook.result.current.move("recent", 1));
		expect(hook.result.current.status?.text).toBe(
			"Recent Transactions moved to position 2 of 7.",
		);
		expect(stamp(hook)).toBe(LATER);
	});

	test("resize", () => {
		const hook = editing();
		act(() => hook.result.current.resize("recent", 6));
		expect(hook.result.current.status?.text).toBe(
			"Recent Transactions is now Full width.",
		);
		expect(stamp(hook)).toBe(LATER);
	});

	test("hide, then show", () => {
		const hook = editing();
		act(() => hook.result.current.hide("recent"));
		expect(hook.result.current.hidden.map((entry) => entry.id)).toContain(
			"recent",
		);
		act(() => hook.result.current.show("recent"));
		expect(hook.result.current.status?.text).toBe("Recent Transactions added.");
	});

	test("reset", () => {
		const hook = editing();
		act(() => hook.result.current.reset());
		expect(hook.result.current.current.widgets).toEqual(defaultWidgets());
		expect(stamp(hook)).toBe(LATER);
	});

	test("rename", () => {
		const hook = editing();
		act(() => hook.result.current.rename("Weekly"));
		expect(hook.result.current.current.name).toBe("Weekly");
		expect(hook.result.current.pills.at(-1)?.name).toBe("Weekly");
		expect(stamp(hook)).toBe(LATER);
	});

	test("remove shows Overview, drops the pill and writes overview to the cookie", () => {
		const hook = editing();
		act(() => hook.result.current.remove());
		expect(hook.result.current.selectedId).toBe("overview");
		expect(hook.result.current.pills.map((pill) => pill.id)).toEqual([
			"overview",
		]);
		expect(hook.result.current.editing).toBe(false);
		expect(cookie()).toBe("overview");
		expect(
			hook.result.current.views.find((view) => view.id === VIEW.id),
		).toMatchObject({ deleted: true, changedAt: LATER });
	});
});

describe("the views are locked while Customize is open (D-661)", () => {
	test("choosing a pill or New view does nothing until Done or Cancel", () => {
		const { result } = open(VIEW.id);
		act(() => result.current.customize());
		act(() => result.current.select("overview"));
		act(() => result.current.newView());
		expect(result.current.selectedId).toBe(VIEW.id);
		expect(result.current.views).toHaveLength(1);
		act(() => result.current.done());
		act(() => result.current.select("overview"));
		expect(result.current.selectedId).toBe("overview");
	});
});

describe("the limit (D-663)", () => {
	const FIVE = [1, 2, 3, 4, 5].map((n) => ({
		...VIEW,
		id: `0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`,
		name: `View ${n}`,
	}));

	test("is reached at 5 live views, and not before", () => {
		expect(open(null, FIVE.slice(0, 4)).result.current.atLimit).toBe(false);
		expect(open(null, FIVE).result.current.atLimit).toBe(true);
	});

	test("deleting one lifts it", () => {
		const { result } = open(FIVE[0]!.id, FIVE);
		act(() => result.current.customize());
		act(() => result.current.remove());
		expect(result.current.atLimit).toBe(false);
	});
});

describe("what the user is told (D-663)", () => {
	const shown = () => {
		const hook = renderHook(() =>
			useDashboardViews({ views: [VIEW], viewId: VIEW.id }),
		);
		render(<Toaster />);
		return hook;
	};

	test("a notice is a toast", async () => {
		const { result } = renderHook(() =>
			useDashboardViews({ views: [], viewId: null }),
		);
		render(<Toaster />);
		act(() => result.current.newView());
		expect(
			await screen.findByText(
				"Overview is ours, so you are editing your own copy of it.",
			),
		).toBeInTheDocument();
	});

	test("discarding changes is a toast", async () => {
		const { result } = shown();
		act(() => result.current.customize());
		act(() => result.current.hide("recent"));
		act(() => result.current.cancel());
		expect(await screen.findByText("Changes discarded.")).toBeInTheDocument();
	});

	test("a refusal is a toast, in the error tone", async () => {
		const only = defaultWidgets().map((entry) => ({
			...entry,
			hidden: entry.id !== "goals",
		}));
		const hook = renderHook(() =>
			useDashboardViews({
				views: [{ ...VIEW, widgets: only }],
				viewId: VIEW.id,
			}),
		);
		render(<Toaster />);
		act(() => hook.result.current.customize());
		act(() => hook.result.current.hide("goals"));
		expect(
			await screen.findByText("Keep at least one widget on your dashboard."),
		).toBeInTheDocument();
	});

	test("a change is not: a move shows on the screen and is read by the live region", async () => {
		const { result } = shown();
		act(() => result.current.customize());
		act(() => result.current.move("recent", 1));
		expect(result.current.status?.kind).toBe("change");
		// Give the toaster time to draw a toast if there were one.
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 150));
		});
		expect(document.querySelector("[data-sonner-toast]")).toBeNull();
		expect(
			screen.queryByText("Recent Transactions moved to position 2 of 7."),
		).toBeNull();
	});
});

describe("one message at a time, in its own tone", () => {
	const only = defaultWidgets().map((entry) => ({
		...entry,
		hidden: entry.id !== "goals",
	}));

	test("a new message takes the place of the one on the screen", async () => {
		const dismiss = vi.spyOn(toast, "dismiss");
		const { result } = renderHook(() =>
			useDashboardViews({ views: [], viewId: null }),
		);
		render(<Toaster />);
		act(() => result.current.newView());
		await screen.findByText(/^Overview is ours/);
		expect(dismiss).not.toHaveBeenCalled();
		act(() => result.current.cancel());
		await screen.findByText("New view discarded.");
		expect(dismiss).toHaveBeenCalledExactlyOnceWith(expect.anything());
		dismiss.mockRestore();
	});

	test("a refusal looks like an error and a notice does not", async () => {
		const { result } = renderHook(() =>
			useDashboardViews({
				views: [{ ...VIEW, widgets: only }],
				viewId: VIEW.id,
			}),
		);
		render(<Toaster />);
		act(() => result.current.customize());
		act(() => result.current.hide("goals"));
		const refusal = await screen.findByText(/^Keep at least one widget/);
		const tone = (element: HTMLElement) =>
			element.parentElement!.querySelector("svg.text-neg-soft");
		expect(tone(refusal)).not.toBeNull();
		act(() => result.current.rename("Other"));
		act(() => result.current.cancel());
		const notice = await screen.findByText("Changes discarded.");
		expect(tone(notice)).toBeNull();
	});
});
