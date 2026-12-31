import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

import { GOLDEN_FORMATS, GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import { overviewRows } from "../../lib/overview";
import { GoalOverview } from "../GoalOverview";
import { draw } from "./draw";

test("each month's figures with their notes, how Goals work, and the hint", () => {
	draw(
		<GoalOverview
			list={GOLDEN_GOAL_LIST}
			formats={GOLDEN_FORMATS}
		/>,
	);
	expect(
		screen.getByRole("heading", { level: 2, name: "Your Goals" }),
	).toBeVisible();
	expect(screen.getByText("Each month")).toBeVisible();
	const rows = within(screen.getByRole("list", { name: "Each month" }));
	expect(
		rows
			.getAllByRole("listitem")
			.map((row) =>
				[...row.querySelectorAll("span > span, li > span:last-child")].map(
					(text) => text.textContent,
				),
			),
	).toEqual(
		overviewRows(GOLDEN_GOAL_LIST, GOLDEN_FORMATS).map((row) => [
			row.label,
			row.amount,
			row.note,
		]),
	);
	const how = screen.getByRole("region", { name: "How Goals work" });
	expect(
		within(how).getByRole("heading", { level: 3, name: "How Goals work" }),
	).toBeVisible();
	expect(how.querySelectorAll("p")).toHaveLength(3);
	expect(
		screen.getByText(
			"Select a Goal to see its progress. Up and down arrows move.",
		),
	).toBeVisible();
});
