import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { ViewPills, type ViewPillsProps } from "../ViewPills";

const PILLS = [
	{ id: "overview", name: "Overview" },
	{ id: "a", name: "Budget watch" },
];

function show(props: Partial<ViewPillsProps> = {}) {
	const onSelect = vi.fn();
	const onCustomize = vi.fn();
	const onNewView = vi.fn();
	const base: ViewPillsProps = {
		pills: PILLS,
		selectedId: "a",
		editing: false,
		canCustomize: true,
		atLimit: false,
		offline: false,
		onSelect,
		onCustomize,
		onNewView,
		returnFocus: 0,
	};
	const view = render(
		<ViewPills
			{...base}
			{...props}
		/>,
	);
	const again = (next: Partial<ViewPillsProps>) =>
		view.rerender(
			<ViewPills
				{...base}
				{...props}
				{...next}
			/>,
		);
	return {
		onSelect,
		onCustomize,
		onNewView,
		again,
		...view,
		user: userEvent.setup(),
	};
}
const customize = () => screen.getByRole("button", { name: "Customize" });
const newView = () => screen.getByRole("button", { name: "New view" });

describe("the view pills (BR-F08-27, AC-F08-35)", () => {
	test("are a named group of Overview and the user's views, the shown one chosen", () => {
		show();
		expect(
			screen.getByRole("radiogroup", { name: "Dashboard views" }),
		).toBeVisible();
		expect(
			screen.getAllByRole("radio").map((radio) => radio.textContent),
		).toEqual(["Overview", "Budget watch"]);
		expect(screen.getByRole("radio", { name: "Budget watch" })).toBeChecked();
	});

	test("choosing a pill reports its id", async () => {
		const { onSelect, user } = show();
		await user.click(screen.getByRole("radio", { name: "Overview" }));
		expect(onSelect).toHaveBeenCalledWith("overview");
	});

	test("a long name does not break the row: it wraps, never overflows", () => {
		show({ pills: [...PILLS, { id: "b", name: "A".repeat(40) }] });
		expect(screen.getByRole("radiogroup")).toHaveClass("flex-wrap");
		expect(screen.getByRole("radiogroup").parentElement).toHaveClass(
			"flex-wrap",
		);
	});

	test("takes a className", () => {
		const { container } = show({ className: "probe" });
		expect(container.firstElementChild).toHaveClass("probe");
	});
});

describe("New view (BR-F08-25, D-660)", () => {
	test("is a dashed pill right after the view pills, on every view", () => {
		show();
		const group = screen.getByRole("radiogroup");
		expect(
			group.compareDocumentPosition(newView())
				& Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(newView()).toHaveClass("border-dashed", "rounded-full");
	});

	test("is there on Overview, where it is the way to make a view", () => {
		show({ selectedId: "overview", canCustomize: false });
		expect(newView()).toBeVisible();
	});

	test("is still there while Customize is open", () => {
		show({ editing: true });
		expect(newView()).toBeVisible();
	});

	test("reports a press, once", async () => {
		const { onNewView, user } = show();
		await user.click(newView());
		expect(onNewView).toHaveBeenCalledOnce();
	});

	test("is reachable and pressed by keyboard", async () => {
		const { onNewView, user } = show({ canCustomize: false });
		newView().focus();
		await user.keyboard("{Enter}");
		expect(onNewView).toHaveBeenCalledOnce();
	});
});

describe("while Customize is open (D-661, AC-F08-35)", () => {
	test("the pills rest: shown, dimmed, taking no press", async () => {
		const { onSelect, user } = show({ editing: true });
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).toBeDisabled();
		await user.click(screen.getByRole("radio", { name: "Overview" }));
		expect(onSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("radio", { name: "Budget watch" })).toBeChecked();
	});

	test("New view rests too: it is marked unavailable and a press does nothing", async () => {
		const { onNewView, user } = show({ editing: true });
		expect(newView()).toHaveAttribute("aria-disabled", "true");
		await user.click(newView());
		expect(onNewView).not.toHaveBeenCalled();
	});

	test("New view stays reachable to a screen reader, unavailable, and not by Enter either", async () => {
		const { onNewView, user } = show({ editing: true });
		newView().focus();
		expect(newView()).toHaveFocus();
		await user.keyboard("{Enter} ");
		expect(onNewView).not.toHaveBeenCalled();
	});

	test("outside Customize the pills and New view take presses", async () => {
		const { onSelect, onNewView, user } = show();
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).not.toBeDisabled();
		expect(newView()).not.toHaveAttribute("aria-disabled");
		await user.click(screen.getByRole("radio", { name: "Overview" }));
		await user.click(newView());
		expect(onSelect).toHaveBeenCalledWith("overview");
		expect(onNewView).toHaveBeenCalledOnce();
	});
});

describe("at the limit of 5 views (BR-F08-25, D-663, AC-F08-35)", () => {
	const REASON = "You can save up to 5 views of your own.";

	test("New view rests and the reason shows under the pills, in sight before anyone presses", () => {
		show({ atLimit: true });
		expect(newView()).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByText(REASON)).toBeVisible();
	});

	test("the reason is read with the button", () => {
		show({ atLimit: true });
		expect(newView()).toHaveAccessibleDescription(REASON);
	});

	test("a press does nothing", async () => {
		const { onNewView, user } = show({ atLimit: true });
		await user.click(newView());
		expect(onNewView).not.toHaveBeenCalled();
	});

	test("the pills themselves still work, and so does Customize", async () => {
		const { onSelect, onCustomize, user } = show({ atLimit: true });
		await user.click(screen.getByRole("radio", { name: "Overview" }));
		await user.click(customize());
		expect(onSelect).toHaveBeenCalledWith("overview");
		expect(onCustomize).toHaveBeenCalledOnce();
	});

	test("below the limit there is no reason", () => {
		show();
		expect(screen.queryByText(REASON)).toBeNull();
		expect(newView()).not.toHaveAccessibleDescription(REASON);
	});

	test("the reason takes a line of its own below the row", () => {
		show({ atLimit: true });
		expect(screen.getByText(REASON)).toHaveClass("basis-full");
	});
});

describe("Customize (BR-F08-25, D-660)", () => {
	test("ends the row, after New view, for an own view", async () => {
		const { onCustomize, user } = show();
		expect(
			newView().compareDocumentPosition(customize())
				& Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		await user.click(customize());
		expect(onCustomize).toHaveBeenCalledOnce();
	});

	test("is not there on Overview, which has nothing to edit", () => {
		show({ selectedId: "overview", canCustomize: false });
		expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
	});

	test("is not there while Customize is open, and the pills stay", () => {
		show({ editing: true });
		expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
		expect(screen.getAllByRole("radio")).toHaveLength(2);
	});
});

describe("focus after Done, Cancel and Delete", () => {
	test("returns to Customize when it is back", () => {
		const { again } = show({ editing: true });
		again({ editing: false, returnFocus: 1 });
		expect(customize()).toHaveFocus();
	});

	test("goes to New view when Customize is not there, as after Cancel on a new view or Delete", () => {
		const { again } = show({ editing: true });
		again({
			editing: false,
			canCustomize: false,
			selectedId: "overview",
			returnFocus: 1,
		});
		expect(newView()).toHaveFocus();
	});

	test("is not moved when no return is asked, as when a pill was chosen", () => {
		const { again } = show({ editing: true });
		again({
			editing: false,
			selectedId: "overview",
			canCustomize: false,
			returnFocus: 0,
		});
		expect(newView()).not.toHaveFocus();
	});
});

describe("with no connection (BR-F08-22, D-667, AC-F08-20)", () => {
	test("Customize and New view rest, with the reason under the pills", async () => {
		const { onCustomize, onNewView, user } = show({ offline: true });
		expect(customize()).toHaveAttribute("aria-disabled", "true");
		expect(newView()).toHaveAttribute("aria-disabled", "true");
		const reason = screen.getByText("You are offline. Connect to save.");
		expect(reason).toBeVisible();
		expect(customize()).toHaveAccessibleDescription(
			"You are offline. Connect to save.",
		);
		expect(newView()).toHaveAccessibleDescription(
			"You are offline. Connect to save.",
		);
		await user.click(customize());
		await user.click(newView());
		expect(onCustomize).not.toHaveBeenCalled();
		expect(onNewView).not.toHaveBeenCalled();
	});

	test("choosing a pill still works: viewing needs no connection", async () => {
		const { onSelect, user } = show({ offline: true });
		await user.click(screen.getByRole("radio", { name: "Overview" }));
		expect(onSelect).toHaveBeenCalledWith("overview");
	});

	test("the reason is not repeated while Customize is open: the bar says it", () => {
		show({ offline: true, editing: true });
		expect(screen.queryByText("You are offline. Connect to save.")).toBeNull();
	});

	test("offline wins over the limit's reason, and the limit's returns online", () => {
		const { again } = show({ offline: true, atLimit: true });
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		expect(
			screen.queryByText("You can save up to 5 views of your own."),
		).toBeNull();
		again({ offline: false });
		expect(
			screen.getByText("You can save up to 5 views of your own."),
		).toBeVisible();
		expect(screen.queryByText("You are offline. Connect to save.")).toBeNull();
	});

	test("coming back online turns both buttons on again", async () => {
		const { again, onCustomize, user } = show({ offline: true });
		again({ offline: false });
		expect(customize()).not.toHaveAttribute("aria-disabled");
		await user.click(customize());
		expect(onCustomize).toHaveBeenCalledOnce();
	});
});

describe("the reason and the look", () => {
	test("with nothing to explain, neither button points at a reason", () => {
		show();
		expect(newView()).not.toHaveAttribute("aria-describedby");
		expect(customize()).not.toHaveAttribute("aria-describedby");
	});

	test("Customize is a small outlined button with an icon", () => {
		show();
		expect(customize()).toHaveClass("h-8", "border-line-strong");
		expect(customize().querySelector("svg")).not.toBeNull();
	});
});
