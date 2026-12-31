import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { ok, route } from "../../hooks/__tests__/helpers";
import { BudgetsHeader, type BudgetsHeaderProps } from "../BudgetsHeader";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => network.resetHandlers());
afterAll(() => network.close());

function renderHeader(props: Partial<BudgetsHeaderProps> = {}) {
	const handlers = {
		onMonthChange: vi.fn(),
		onViewChange: vi.fn(),
		onAdd: vi.fn(),
	};
	const view = renderInApp(
		<BudgetsHeader
			month="2026-10"
			current="2026-11"
			dateLocale="en-IN"
			numberLocale="hi-IN-u-nu-latn"
			asOf={null}
			view="list"
			{...handlers}
			{...props}
		/>,
	);
	return { ...view, ...handlers, user: userEvent.setup() };
}

describe("BudgetsHeader (BR-F04-14)", () => {
	// AC-F04-35: only one shows at a width, and that one takes the focus the page lost.
	test("both Add a Budget buttons can take a lost focus", () => {
		renderHeader();
		for (const add of screen.getAllByRole("button", { name: "Add a Budget" }))
			expect(add).toHaveAttribute("data-page-add");
	});

	test("in order: the title, the month control, List or Table, then Add a Budget", () => {
		renderHeader();
		const order = [
			screen.getByRole("heading", { level: 1, name: "Budgets" }),
			screen.getByRole("button", { name: "Previous month" }),
			screen.getByRole("radiogroup", { name: "Show Budgets as" }),
			...screen.getAllByRole("button", { name: "Add a Budget" }),
		];
		for (let i = 1; i < order.length; i++) {
			expect(
				(order[i - 1] as HTMLElement).compareDocumentPosition(
					order[i] as HTMLElement,
				) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		}
	});

	test('shows "as of" beside the title when given', () => {
		renderHeader({ asOf: "as of 2:05 pm" });
		expect(screen.getByText("as of 2:05 pm")).toBeVisible();
	});

	test('shows no "as of" without one', () => {
		renderHeader();
		expect(screen.queryByText(/^as of/)).not.toBeInTheDocument();
	});

	test("the arrows ask for the month before and after", async () => {
		const { user, onMonthChange } = renderHeader();
		await user.click(screen.getByRole("button", { name: "Previous month" }));
		await user.click(screen.getByRole("button", { name: "Next month" }));
		expect(onMonthChange.mock.calls).toEqual([["2026-09"], ["2026-11"]]);
	});

	test("the arrows work across a year's end", async () => {
		const { user, onMonthChange } = renderHeader({ month: "2027-01" });
		await user.click(screen.getByRole("button", { name: "Previous month" }));
		expect(onMonthChange).toHaveBeenCalledWith("2026-12");
	});

	test("a month in another locale is named in it", () => {
		renderHeader({ dateLocale: "de-DE" });
		expect(screen.getByRole("button", { name: "Oktober 2026" })).toBeVisible();
	});

	test("List or Table reports the choice", async () => {
		const { user, onViewChange } = renderHeader();
		await user.click(screen.getByRole("radio", { name: "Table" }));
		expect(onViewChange).toHaveBeenCalledWith("table");
	});

	test("choosing List from Table reports List", async () => {
		const { user, onViewChange } = renderHeader({ view: "table" });
		await user.click(screen.getByRole("radio", { name: "List" }));
		expect(onViewChange).toHaveBeenCalledWith("list");
	});

	test("shows the view it is given", () => {
		renderHeader({ view: "table" });
		expect(screen.getByRole("radio", { name: "Table" })).toBeChecked();
	});
});

describe("BudgetsHeader: what it hands to its parts", () => {
	const button = (name: string) => screen.getByRole("button", { name });

	// The range runs from 36 months back to 12 ahead of the current month.
	test.each([
		["2023-11", true, false],
		["2023-12", false, false],
		["2027-10", false, false],
		["2027-11", false, true],
	] as const)(
		"in %s, Previous month rests: %s, and Next month rests: %s",
		(month, first, last) => {
			renderHeader({ month });
			const rests = (name: string) =>
				button(name).getAttribute("aria-disabled") === "true"
				|| button(name).hasAttribute("disabled");
			expect(rests("Previous month")).toBe(first);
			expect(rests("Next month")).toBe(last);
		},
	);

	test("the month opens a grid on that month, with its figures; picking one reports it and closes", async () => {
		route(network, "get", "/api/budgets/summary", () =>
			ok({
				year: 2026,
				months: [{ month: "2026-09", utilizationTenths: 810 }],
			}),
		);
		const { user, onMonthChange } = renderHeader({ numberLocale: "de-DE" });
		await user.click(button("October 2026"));
		const dialog = await screen.findByRole("dialog", { name: "Choose a month" });
		expect(
			within(dialog).getByRole("option", { name: "October 2026" }),
		).toHaveAttribute("aria-selected", "true");
		expect(
			within(dialog).getByRole("option", {
				name: "November 2026, this month",
			}),
		).toBeVisible();
		await user.click(
			await within(dialog).findByRole("option", {
				name: "September 2026, 81,0\u00a0%",
			}),
		);
		expect(onMonthChange).toHaveBeenCalledExactlyOnceWith("2026-09");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	test("the grid names its months in the profile's language and stops at the range's end", async () => {
		route(network, "get", "/api/budgets/summary", () =>
			ok({ year: 2027, months: [] }),
		);
		const { user } = renderHeader({ month: "2027-11", dateLocale: "de-DE" });
		await user.click(button("November 2027"));
		const dialog = await screen.findByRole("dialog");
		expect(
			within(dialog).getByRole("option", { name: "Oktober 2027" }),
		).not.toHaveAttribute("aria-disabled", "true");
		expect(
			within(dialog).getByRole("option", { name: "Dezember 2027" }),
		).toHaveAttribute("aria-disabled", "true");
	});

	test("the month control fills the row on a phone", () => {
		renderHeader();
		expect(button("Previous month").parentElement).toHaveClass("max-md:w-full");
	});

	test("List or Table is small, and List shows as chosen", () => {
		renderHeader();
		const list = screen.getByRole("radio", { name: "List" });
		expect(list).toBeChecked();
		expect(list.closest("label")).toHaveClass("h-6.5");
	});

	test("both Add a Budget buttons are named, have a plus and ask to add", async () => {
		const { user, onAdd } = renderHeader();
		const adds = screen.getAllByRole("button", { name: "Add a Budget" });
		expect(adds).toHaveLength(2);
		const [wide, phone] = adds as [HTMLElement, HTMLElement];
		expect(wide).toHaveClass("border-line-strong");
		expect(phone).toHaveClass("size-11");
		for (const [i, add] of adds.entries()) {
			expect(add.querySelector("svg.lucide-plus")).not.toBeNull();
			await user.click(add);
			expect(onAdd).toHaveBeenCalledTimes(i + 1);
		}
	});
});
