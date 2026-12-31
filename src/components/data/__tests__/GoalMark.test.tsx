import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { GOAL_ICON_MARKS } from "@/components/data/goalIcons";
import { GoalMark } from "@/components/data/GoalMark";
import { GOAL_COLORS, GOAL_ICONS } from "@/lib/goals/model";

const mark = (node: React.ReactElement) =>
	render(node).container.firstElementChild as HTMLElement;

describe("GOAL_ICON_MARKS (BR-F06-04)", () => {
	test("draws every fixed icon, each its own, and no others", () => {
		expect(Object.keys(GOAL_ICON_MARKS).sort()).toEqual([...GOAL_ICONS].sort());
		expect(new Set(Object.values(GOAL_ICON_MARKS)).size).toBe(GOAL_ICONS.length);
	});
});

describe("GoalMark", () => {
	test.each(GOAL_ICONS)("%s draws the icon of that name", (icon) => {
		const svg = mark(
			<GoalMark
				icon={icon}
				color="blue"
			/>,
		).querySelector("svg");
		expect(svg).toHaveClass(`lucide-${icon}`);
	});

	test.each(GOAL_COLORS)("%s paints the icon and its tint", (color) => {
		const { style } = mark(
			<GoalMark
				icon="plane"
				color={color}
			/>,
		);
		expect(style.color).toBe(`var(--goal-${color})`);
		expect(style.background).toContain(`var(--goal-${color}) 15%`);
	});

	test("says nothing to a screen reader, since the name is beside it", () => {
		const node = mark(
			<GoalMark
				icon="plane"
				color="teal"
			/>,
		);
		expect(node).toHaveAttribute("aria-hidden", "true");
		expect(node).toHaveTextContent("");
	});

	test.each([
		[undefined, "size-10"],
		["sm", "size-7"],
		["lg", "size-12"],
	] as const)("size %s is %s", (size, expected) => {
		const node = mark(
			<GoalMark
				icon="plane"
				color="teal"
				{...(size ? { size } : {})}
				className="mt-1"
			/>,
		);
		expect(node).toHaveClass(expected, "mt-1", "shrink-0");
	});

	test.each([
		["sm", "size-3.5"],
		["md", "size-5"],
		["lg", "size-6"],
	] as const)("the icon grows with it: %s holds one of %s", (size, expected) => {
		const node = mark(
			<GoalMark
				icon="plane"
				color="teal"
				size={size}
			/>,
		);
		expect(node.querySelector("svg")).toHaveClass(expected);
	});
});
