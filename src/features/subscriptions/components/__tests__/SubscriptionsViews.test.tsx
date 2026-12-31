import { onlineManager } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { ok, route, testClient } from "../../hooks/__tests__/helpers";
import { DEFAULT_SORTING, TABLE_CAPTION } from "../../lib/table";
import {
	listPage,
	monthsAnswer,
	subscriptionList,
} from "../../lib/__tests__/fixtures";
import {
	SubscriptionsViews,
	type SubscriptionsViewsProps,
} from "../SubscriptionsViews";
import { CAL, rowWidth } from "./calendar-data";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
	vi.unstubAllGlobals();
	network.resetHandlers();
	onlineManager.setOnline(true);
	vi.restoreAllMocks();
});
afterAll(() => network.close());

const GOLDEN = subscriptionList();

function setup(props: Partial<SubscriptionsViewsProps> = {}) {
	// The calendar reads a month's charges and figures; the list and the table read nothing.
	route(network, "get", "/api/transactions", () => ok(listPage([])));
	route(network, "get", "/api/subscriptions/months", (request) => {
		const query = new URL(request.path, "http://x").searchParams;
		return ok(monthsAnswer(query.get("from")!, query.get("to")!));
	});
	rowWidth(800);
	// The filter left one of the four.
	const shown = { ...GOLDEN, items: GOLDEN.items.slice(0, 1) };
	return render(
		<AppProviders
			navigate={vi.fn()}
			queryClient={testClient()}
		>
			<SubscriptionsViews
				view="list"
				shown={shown}
				items={GOLDEN.items}
				formats={CAL}
				selected={null}
				onSelect={vi.fn()}
				arrows="select"
				category={null}
				onClearCategory={vi.fn()}
				endedOpen={false}
				onEndedOpenChange={vi.fn()}
				endedAll={false}
				onEndedAllChange={vi.fn()}
				onAction={vi.fn()}
				sorting={DEFAULT_SORTING}
				onSortingChange={vi.fn()}
				isWide
				markedDue={null}
				onSelectItem={vi.fn()}
				{...props}
			/>
		</AppProviders>,
	);
}

const list = () => screen.queryByRole("grid", { name: "Subscriptions" });
const table = () => screen.queryByRole("grid", { name: TABLE_CAPTION });
const calendar = () => screen.queryByRole("table", { name: "November 2026" });

describe("the view of the Subscriptions page (BR-F05-21)", () => {
	test("the list shows the Subscriptions the filter left", () => {
		setup({ view: "list" });
		expect(list()).toBeVisible();
		expect(screen.getByText("Netflix")).toBeVisible();
		expect(screen.queryByText("Cult Gym")).toBeNull();
		expect(table()).toBeNull();
		expect(calendar()).toBeNull();
	});

	test("the list shows the category the filter is on, with a way to clear it", async () => {
		const onClearCategory = vi.fn();
		setup({ view: "list", category: "entertainment", onClearCategory });
		await userEvent.click(screen.getByRole("button", { name: "Show all" }));
		expect(onClearCategory).toHaveBeenCalledOnce();
	});

	test("the table shows the Subscriptions the filter left", () => {
		setup({ view: "table" });
		expect(table()).toBeVisible();
		expect(screen.getByText("Netflix")).toBeVisible();
		expect(screen.queryByText("Cult Gym")).toBeNull();
		expect(list()).toBeNull();
		expect(calendar()).toBeNull();
	});

	test("the calendar shows every Subscription, whatever the filter", async () => {
		setup({ view: "calendar" });
		expect(
			await screen.findByRole("table", { name: "November 2026" }),
		).toBeVisible();
		expect(list()).toBeNull();
		expect(table()).toBeNull();
	});

	test("below 768 px the calendar is a list of weeks", async () => {
		setup({ view: "calendar", isWide: false });
		expect(
			await screen.findByRole("heading", { level: 3, name: "1 Nov" }),
		).toBeVisible();
		expect(calendar()).toBeNull();
	});
});

describe("what each view is given", () => {
	const [NETFLIX] = GOLDEN.items;
	const ended = Array.from({ length: 6 }, (_, i) => ({
		...NETFLIX!,
		id: `0192f0c4-0000-7000-8000-00000000000${i}`,
		name: `Old plan ${i}`,
		status: "ended" as const,
		endDate: `2026-0${i + 1}-15`,
		nextDueOn: null,
	}));
	const row = (name: RegExp) => screen.getByRole("row", { name });

	test.each(["list", "table"] as const)(
		"the %s marks the selection and reports a press on another row",
		async (view) => {
			const onSelect = vi.fn();
			setup({ view, shown: GOLDEN, selected: NETFLIX!.id, onSelect });
			expect(row(/Netflix/)).toHaveAttribute("aria-selected", "true");
			await userEvent.click(row(/Cult Gym/));
			expect(onSelect).toHaveBeenCalledExactlyOnceWith(GOLDEN.items[1]!.id);
		},
	);

	test.each(["list", "table"] as const)(
		"in the %s the arrow keys do what the page says",
		async (view) => {
			const onSelect = vi.fn();
			setup({ view, shown: GOLDEN, arrows: "focus", onSelect });
			await userEvent.keyboard("{ArrowDown}");
			expect(onSelect).not.toHaveBeenCalled();
			expect(document.activeElement).toHaveAttribute("data-key");
		},
	);

	test("the list opens and widens its Ended group as told", async () => {
		const onEndedOpenChange = vi.fn();
		const onEndedAllChange = vi.fn();
		const { unmount } = setup({
			shown: { ...GOLDEN, items: ended },
			onEndedOpenChange,
		});
		expect(screen.queryByRole("grid", { name: /^Ended/ })).toBeNull();
		await userEvent.click(screen.getByRole("button", { name: /^Ended/ }));
		expect(onEndedOpenChange).toHaveBeenCalledExactlyOnceWith(true);
		unmount();

		const five = setup({
			shown: { ...GOLDEN, items: ended },
			endedOpen: true,
			onEndedAllChange,
		});
		expect(screen.queryByText("Old plan 0")).toBeNull();
		await userEvent.click(screen.getByRole("button", { name: "Show all 6" }));
		expect(onEndedAllChange).toHaveBeenCalledExactlyOnceWith(true);
		five.unmount();

		setup({
			shown: { ...GOLDEN, items: ended },
			endedOpen: true,
			endedAll: true,
		});
		expect(screen.getByText("Old plan 0")).toBeVisible();
	});

	test("the list's row menu reports its action", async () => {
		const onAction = vi.fn();
		setup({ onAction });
		// Only the calendar needs the measured width; the menu uses the real observer.
		vi.unstubAllGlobals();
		await userEvent.click(
			screen.getByRole("button", { name: "Actions for Netflix" }),
		);
		await userEvent.click(screen.getByRole("menuitem", { name: /^Edit/ }));
		expect(onAction).toHaveBeenCalledExactlyOnceWith("edit", NETFLIX!.id);
	});

	test("the table takes the page's sort and hands back a new one", async () => {
		const onSortingChange = vi.fn();
		setup({
			view: "table",
			sorting: [{ id: "name", desc: false }],
			onSortingChange,
		});
		const heading = screen.getByRole("columnheader", { name: /^Name/ });
		expect(heading).toHaveAttribute("aria-sort", "ascending");
		await userEvent.click(heading);
		expect(onSortingChange).toHaveBeenCalledOnce();
	});

	test("the table shows the category the filter is on, with a way to clear it", async () => {
		const onClearCategory = vi.fn();
		setup({ view: "table", category: "entertainment", onClearCategory });
		await userEvent.click(screen.getByRole("button", { name: "Show all" }));
		expect(onClearCategory).toHaveBeenCalledOnce();
	});

	test("the calendar marks the picked charge and reports another", async () => {
		const onSelectItem = vi.fn();
		setup({
			view: "calendar",
			selected: NETFLIX!.id,
			markedDue: "2026-11-05",
			onSelectItem,
		});
		const chip = await screen.findByRole("button", { name: /^Netflix, .*due$/ });
		expect(chip).toHaveClass("bg-accent-soft");
		const other = screen.getByRole("button", { name: /^Cult Gym, .*due$/ });
		expect(other).not.toHaveClass("bg-accent-soft");
		await userEvent.click(other);
		expect(onSelectItem).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ subscriptionId: GOLDEN.items[1]!.id }),
		);
	});
});
