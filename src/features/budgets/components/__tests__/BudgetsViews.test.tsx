import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import type { BudgetMonthAnswer } from "../../lib/types";
import type { Formats } from "../../lib/labels";
import { monthAnswer } from "../../lib/__tests__/fixtures";
import { BudgetsViews, type BudgetsViewsProps } from "../BudgetsViews";

const IN: Formats = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
};

const OCTOBER = monthAnswer("2026-10");
const NOT_BUDGETED_ONLY: BudgetMonthAnswer = {
	...OCTOBER,
	budgets: [],
	inactive: [],
};
const NOTHING: BudgetMonthAnswer = {
	...OCTOBER,
	budgets: [],
	unbudgeted: [],
	inactive: [],
};

function setup(props: Partial<BudgetsViewsProps> = {}) {
	return render(
		<BudgetsViews
			view="list"
			wide
			shown={OCTOBER}
			formats={IN}
			filter={null}
			onFilterChange={vi.fn()}
			selected={null}
			onSelect={vi.fn()}
			arrows="select"
			sorting={[]}
			onSortingChange={vi.fn()}
			todayShare={null}
			onAdd={vi.fn()}
			onChangeLimit={vi.fn()}
			onDelete={vi.fn()}
			{...props}
		/>,
	);
}

const list = () => screen.queryByRole("grid", { name: "Budgets" });
const table = () => screen.queryByRole("grid", { name: /Select a column heading/ });

describe("the month's view (BR-F04-14, BR-F04-18, D-570)", () => {
	test("the list is the default", () => {
		setup();
		expect(list()).toBeVisible();
		expect(table()).toBeNull();
	});

	test("the remembered table shows from 768 px, for a month with a Budget", () => {
		setup({ view: "table", wide: true });
		expect(table()).toBeVisible();
		expect(list()).toBeNull();
	});

	test("below 768 px a remembered table shows the list", () => {
		setup({ view: "table", wide: false });
		expect(list()).toBeVisible();
		expect(table()).toBeNull();
	});

	test("a month with no Budget shows the list even when the table is remembered", () => {
		setup({ view: "table", wide: true, shown: NOT_BUDGETED_ONLY });
		expect(list()).toBeVisible();
		expect(table()).toBeNull();
	});

	test("a month with no row at all shows neither", () => {
		const view = setup({ shown: NOTHING });
		expect(list()).toBeNull();
		expect(table()).toBeNull();
		expect(view.container).toBeEmptyDOMElement();
	});
});

describe("what it hands to the list and the table", () => {
	const row = (key: string) =>
		document.querySelector<HTMLElement>(
			`[role="row"][data-key="${key}"]`,
		) as HTMLElement;
	const ONE_BUDGET: BudgetMonthAnswer = {
		...NOTHING,
		budgets: OCTOBER.budgets.slice(0, 1),
	};
	const views = [["list"], ["table"]] as const;

	test("one Budget is enough for the table", () => {
		setup({ view: "table", shown: ONE_BUDGET });
		expect(table()).toBeVisible();
	});

	test("one Not budgeted category, or one Not active, is enough for the list", () => {
		const { unmount } = setup({
			shown: { ...NOTHING, unbudgeted: OCTOBER.unbudgeted.slice(0, 1) },
		});
		expect(list()).toBeVisible();
		unmount();
		setup({
			shown: {
				...NOTHING,
				inactive: monthAnswer("2026-09").inactive.slice(0, 1),
			},
		});
		expect(screen.getByText("Not active this month · 1")).toBeVisible();
	});

	test.each(views)(
		"the %s shows the selection, and a press selects",
		async (view) => {
			const onSelect = vi.fn();
			setup({ view, selected: "food", onSelect });
			expect(row("budget:food")).toHaveAttribute("aria-selected", "true");
			await userEvent.click(row("budget:shopping"));
			expect(onSelect).toHaveBeenCalledExactlyOnceWith("shopping");
		},
	);

	test.each(views)(
		"the %s filters by state, and Show all clears it",
		async (view) => {
			const onFilterChange = vi.fn();
			setup({ view, filter: "over", onFilterChange });
			expect(row("budget:shopping")).toBeNull();
			await userEvent.click(screen.getByRole("button", { name: "Show all" }));
			expect(onFilterChange).toHaveBeenCalledExactlyOnceWith(null);
		},
	);

	test.each(views)("the %s moves focus only, in the focus mode", async (view) => {
		const onSelect = vi.fn();
		setup({ view, arrows: "focus", onSelect });
		await userEvent.keyboard("{ArrowDown}");
		expect(row("budget:entertainment")).toHaveFocus();
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("the table shows the page's sort and reports a new one", async () => {
		const onSortingChange = vi.fn();
		setup({
			view: "table",
			sorting: [{ id: "spentMinor", desc: true }],
			onSortingChange,
		});
		expect(screen.getByRole("columnheader", { name: "Spent" })).toHaveAttribute(
			"aria-sort",
			"descending",
		);
		await userEvent.click(screen.getByRole("columnheader", { name: "Limit" }));
		expect(onSortingChange).toHaveBeenCalledOnce();
	});

	test("the list marks today, and its buttons answer with their category", async () => {
		const onAdd = vi.fn();
		const onChangeLimit = vi.fn();
		const onDelete = vi.fn();
		setup({
			shown: monthAnswer("2026-09"),
			todayShare: 0.5,
			onAdd,
			onChangeLimit,
			onDelete,
		});
		expect(
			row("budget:food").querySelector('[data-part="today"]'),
		).not.toBeNull();
		const press = (key: string, name: string) =>
			userEvent.click(within(row(key)).getByRole("button", { name }));
		await press("unbudgeted:health", "Add a Budget");
		expect(onAdd).toHaveBeenCalledExactlyOnceWith("health");
		await press("unbudgeted:transportation", "Change limit");
		expect(onChangeLimit).toHaveBeenCalledExactlyOnceWith("transportation");
		await userEvent.click(
			screen.getByRole("button", { name: "Not active this month · 1" }),
		);
		await press("inactive:transportation", "Delete");
		expect(onDelete).toHaveBeenCalledExactlyOnceWith("transportation");
	});
});
