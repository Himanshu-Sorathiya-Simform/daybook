import { screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { GoalsHeader, type GoalsHeaderProps } from "../GoalsHeader";
import { draw } from "./draw";

function show(props: Partial<GoalsHeaderProps> = {}) {
	const onViewChange = vi.fn();
	const onAdd = vi.fn();
	const view = draw(
		<GoalsHeader
			count="2 of 3 active"
			asOf={null}
			view="list"
			onViewChange={onViewChange}
			hasSwitch
			onAdd={onAdd}
			{...props}
		/>,
	);
	return { ...view, onViewChange, onAdd };
}
const views = () => screen.queryByRole("radiogroup", { name: "Show Goals as" });
const add = () => screen.queryByRole("button", { name: "New Goal" });

describe("GoalsHeader (BR-F06-22)", () => {
	test("the title, the count, the switch and New Goal", () => {
		show();
		expect(
			screen.getByRole("heading", { level: 1, name: "Goals" }),
		).toBeVisible();
		expect(screen.getByText("2 of 3 active")).toBeVisible();
		expect(views()).toBeVisible();
		expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
		expect(screen.getByRole("radio", { name: "Timeline" })).not.toBeChecked();
		expect(add()).toBeVisible();
		expect(screen.queryByText(/^as of/)).toBeNull();
	});

	test("without a Goal to count, one to draw or the list loaded, only the title", () => {
		const { container } = show({ count: null, hasSwitch: false, onAdd: null });
		expect(views()).toBeNull();
		expect(add()).toBeNull();
		expect(container).toHaveTextContent(/^Goals$/);
	});

	test("offline it says from when the figures are", () => {
		show({ asOf: "as of 14:05" });
		expect(screen.getByText("as of 14:05")).toBeVisible();
	});

	test("the switch reports the view, each way", async () => {
		const { user, onViewChange, again } = show();
		await user.click(screen.getByText("Timeline"));
		expect(onViewChange).toHaveBeenCalledExactlyOnceWith("timeline");
		again(
			<GoalsHeader
				count={null}
				asOf={null}
				view="timeline"
				onViewChange={onViewChange}
				hasSwitch
				onAdd={null}
			/>,
		);
		expect(screen.getByRole("radio", { name: "Timeline" })).toBeChecked();
		await user.click(screen.getByText("List"));
		expect(onViewChange).toHaveBeenLastCalledWith("list");
	});

	test("New Goal opens the form, and is the page's button for a lost focus", async () => {
		const { user, onAdd } = show();
		expect(add()).toHaveAttribute("data-page-add");
		expect(add()?.querySelector("svg")).not.toBeNull();
		await user.click(add()!);
		expect(onAdd).toHaveBeenCalledOnce();
	});

	test("on a phone the switch is gone and New Goal is an icon with its name kept", () => {
		show();
		expect(views()).toHaveClass("max-md:hidden");
		expect(add()).toHaveClass("max-md:w-11", "max-md:justify-center");
		expect(screen.getByText("New Goal")).toHaveClass("max-md:sr-only");
	});

	test("the switch is the small one", () => {
		const { container } = show();
		expect(
			container.querySelectorAll("[role=radiogroup] .h-6\\.5"),
		).toHaveLength(2);
	});
});
