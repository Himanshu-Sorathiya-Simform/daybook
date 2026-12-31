import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { goalIdeas } from "../../lib/ideas";
import { GoalIdeas } from "../GoalIdeas";
import { draw, markOf } from "./draw";

const SUMMARY = { spentMonthlyMinor: 2960850 };

test("four ideas, each a button with its icon, its title and what it is", () => {
	draw(
		<GoalIdeas
			summary={SUMMARY}
			formats={GOLDEN_FORMATS}
			onPick={vi.fn()}
		/>,
	);
	expect(screen.getAllByRole("listitem")).toHaveLength(4);
	const buttons = screen.getAllByRole("button");
	expect(buttons.map((button) => button.textContent)).toEqual([
		"Emergency fund 3 months of your spending, about ₹90,000",
		"Vacation A trip with a date",
		"Car A bigger target, by what you can save",
		"Something else Start from blank",
	]);
	for (const button of buttons) expect(markOf(button, "size-10")).not.toBeNull();
	const looks = buttons.map((button) => markOf(button, "size-10")?.outerHTML);
	expect(new Set(looks).size).toBe(4);
});

test("each opens the form with its own values", async () => {
	const onPick = vi.fn();
	const { user } = draw(
		<GoalIdeas
			summary={SUMMARY}
			formats={GOLDEN_FORMATS}
			onPick={onPick}
		/>,
	);
	for (const button of screen.getAllByRole("button")) await user.click(button);
	expect(onPick.mock.calls.map(([preset]) => preset as unknown)).toEqual(
		goalIdeas(SUMMARY, GOLDEN_FORMATS).map(({ preset }) => preset),
	);
});
