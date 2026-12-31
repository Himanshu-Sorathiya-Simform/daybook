import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { GOAL_COLORS, GOAL_ICONS } from "@/lib/goals/model";
import { COLOR_NAMES, type GoalLook, ICON_NAMES } from "../../lib/look";
import { IconColorPicker } from "../IconColorPicker";
import { draw } from "./draw";

const LOOK: GoalLook = { icon: "car", color: "orange" };
function show(isDisabled = false) {
	const onChange = vi.fn();
	const view = draw(
		<IconColorPicker
			value={LOOK}
			onChange={onChange}
			isDisabled={isDisabled}
		/>,
	);
	return { ...view, onChange };
}
const icons = () => screen.getByRole("radiogroup", { name: "Icon" });
const colors = () => screen.getByRole("radiogroup", { name: "Color" });
const tiles = (group: HTMLElement) => within(group).getAllByRole("radio");

describe("IconColorPicker (BR-F06-04, BR-F06-27)", () => {
	test("a named tile for every icon and every color, in their order, the Goal's chosen", () => {
		show();
		const named = (group: HTMLElement, names: string[]) => {
			expect(tiles(group)).toHaveLength(names.length);
			names.forEach((name, index) =>
				expect(tiles(group)[index]).toHaveAccessibleName(name),
			);
		};
		named(
			icons(),
			GOAL_ICONS.map((icon) => ICON_NAMES[icon]),
		);
		named(
			colors(),
			GOAL_COLORS.map((color) => COLOR_NAMES[color]),
		);
		expect(within(icons()).getByRole("radio", { checked: true })).toBe(
			within(icons()).getByRole("radio", { name: "Car" }),
		);
		expect(within(colors()).getByRole("radio", { checked: true })).toBe(
			within(colors()).getByRole("radio", { name: "Orange" }),
		);
	});

	test("the chosen one's name stands beside the label, for the eye alone", () => {
		show();
		const beside = icons().querySelector("[aria-hidden=true].text-ink-2");
		expect(beside).toHaveTextContent("Car");
		expect(
			colors().querySelector("[aria-hidden=true].text-ink-2"),
		).toHaveTextContent("Orange");
	});

	test("the chosen color has a check, and each color is its own", () => {
		show();
		const swatches = [
			...colors().querySelectorAll<HTMLElement>(
				"[aria-hidden=true].size-6\\.5",
			),
		];
		expect(swatches.map((each) => each.style.background)).toEqual(
			GOAL_COLORS.map((color) => `var(--goal-${color})`),
		);
		const marks = swatches.flatMap((each) => [...each.querySelectorAll("svg")]);
		expect(marks.map((mark) => mark.getAttribute("stroke-width"))).toEqual([
			"3",
		]);
		expect(swatches.map((each) => each.querySelector("svg") !== null)).toEqual(
			GOAL_COLORS.map((color) => color === "orange"),
		);
	});

	test("each icon is drawn, every one differently", () => {
		show();
		const drawn = [...icons().querySelectorAll("svg")].map(
			(icon) => icon.outerHTML,
		);
		expect(new Set(drawn).size).toBe(GOAL_ICONS.length);
	});

	test("the focus starts on the chosen icon, never on a color", () => {
		show();
		expect(within(icons()).getByRole("radio", { name: "Car" })).toHaveFocus();
	});

	test("choosing one keeps the other", async () => {
		const { user, onChange } = show();
		await user.click(within(icons()).getByText("Plane"));
		expect(onChange).toHaveBeenLastCalledWith({
			icon: "plane",
			color: "orange",
		});
		await user.click(within(colors()).getByText("Teal"));
		expect(onChange).toHaveBeenLastCalledWith({ icon: "car", color: "teal" });
	});

	test("while a save is out none can be chosen", async () => {
		const { user, onChange } = show(true);
		for (const tile of [...tiles(icons()), ...tiles(colors())])
			expect(tile).toBeDisabled();
		await user.click(within(icons()).getByText("Plane"));
		expect(onChange).not.toHaveBeenCalled();
	});
});
