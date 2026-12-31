import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import {
	SubscriptionsHeader,
	type SubscriptionsHeaderProps,
} from "../SubscriptionsHeader";

function renderHeader(props: Partial<SubscriptionsHeaderProps> = {}) {
	const onViewChange = vi.fn();
	const onAdd = vi.fn();
	const view = renderInApp(
		<SubscriptionsHeader
			asOf={null}
			view="list"
			hasSwitch
			onViewChange={onViewChange}
			onAdd={onAdd}
			{...props}
		/>,
	);
	return { ...view, onViewChange, onAdd, user: userEvent.setup() };
}

const choices = () =>
	screen.getAllByRole("radio").map((radio) => radio.getAttribute("value"));

describe("SubscriptionsHeader (BR-F05-21)", () => {
	test("the title and the switch, in that order", () => {
		renderHeader();
		const title = screen.getByRole("heading", {
			level: 1,
			name: "Subscriptions",
		});
		const group = screen.getByRole("radiogroup", {
			name: "Show Subscriptions as",
		});
		expect(
			title.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	test("the switch always draws List, Calendar and Table, in that order", () => {
		renderHeader();
		expect(choices()).toEqual(["list", "calendar", "table"]);
	});

	// D-629
	test("Table is hidden below 768 px by CSS, so the server draws the final switch", () => {
		renderHeader();
		const hiddenBelow768 = (name: string) =>
			screen.getByRole("radio", { name }).closest(".max-md\\:hidden") !== null;
		expect(hiddenBelow768("Table")).toBe(true);
		expect(hiddenBelow768("List")).toBe(false);
		expect(hiddenBelow768("Calendar")).toBe(false);
	});

	test.each(["list", "calendar", "table"] as const)(
		"%s is the checked one when it shows",
		(view) => {
			renderHeader({ view });
			expect(
				screen.getByRole("radio", { checked: true }),
			).toHaveAccessibleName(
				{ list: "List", calendar: "Calendar", table: "Table" }[view],
			);
		},
	);

	test("choosing another view reports it", async () => {
		const { user, onViewChange } = renderHeader();
		await user.click(screen.getByRole("radio", { name: "Calendar" }));
		expect(onViewChange).toHaveBeenCalledWith("calendar");
		await user.click(screen.getByRole("radio", { name: "Table" }));
		expect(onViewChange).toHaveBeenLastCalledWith("table");
	});

	test("the arrow keys move from one view to the next", async () => {
		const { user, onViewChange } = renderHeader({ view: "calendar" });
		await user.tab();
		await user.keyboard("{ArrowRight}");
		expect(onViewChange).toHaveBeenLastCalledWith("table");
	});

	test("choosing the checked view again changes nothing", async () => {
		const { user, onViewChange } = renderHeader();
		await user.click(screen.getByRole("radio", { name: "List" }));
		expect(onViewChange).not.toHaveBeenCalled();
	});

	test("leaves the switch out when there is nothing to show", () => {
		renderHeader({ hasSwitch: false });
		expect(screen.queryByRole("radiogroup")).toBeNull();
		expect(
			screen.getByRole("heading", { level: 1, name: "Subscriptions" }),
		).toBeVisible();
	});

	test('shows "as of" beside the title when given', () => {
		renderHeader({ asOf: "as of 2:05 pm" });
		expect(screen.getByText("as of 2:05 pm")).toBeVisible();
	});

	test('has no "as of" online', () => {
		renderHeader();
		expect(screen.queryByText(/^as of /)).toBeNull();
	});

	// AC-F05-46
	test("has Add a Subscription after the switch, and pressing it asks to add", async () => {
		const { user, onAdd } = renderHeader();
		const switchAt = screen.getByRole("radiogroup");
		const add = screen.getByRole("button", { name: "Add a Subscription" });
		expect(
			switchAt.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		await user.click(add);
		expect(onAdd).toHaveBeenCalledOnce();
	});

	test("Add keeps its name below 768 px, where only its icon shows", () => {
		renderHeader();
		const add = screen.getByRole("button", { name: "Add a Subscription" });
		expect(add.querySelector(".max-md\\:sr-only")).not.toBeNull();
		expect(add.querySelector("svg")).not.toBeNull();
	});

	test("shows Add with no switch, as an empty list does", () => {
		renderHeader({ hasSwitch: false });
		expect(screen.queryByRole("radiogroup")).toBeNull();
		expect(
			screen.getByRole("button", { name: "Add a Subscription" }),
		).toBeVisible();
	});
});

test("the switch is the small one, and Add has a plus", () => {
	renderHeader();
	expect(screen.getByRole("radio", { name: "List" }).closest("label")).toHaveClass(
		"h-6.5",
	);
	expect(
		screen
			.getByRole("button", { name: "Add a Subscription" })
			.querySelector("svg"),
	).toHaveClass("lucide-plus");
});

test("Add is marked as the page's add button, where lost focus goes", () => {
	renderHeader();
	expect(
		screen.getByRole("button", { name: "Add a Subscription" }),
	).toHaveAttribute("data-page-add");
});
