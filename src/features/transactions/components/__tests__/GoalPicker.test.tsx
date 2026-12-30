import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import type { GoalChoice } from "../../lib/goals";
import { GoalPicker, type GoalPickerProps } from "../GoalPicker";

const CHOICES: GoalChoice[] = [
	{
		id: "v",
		icon: "plane",
		color: "teal",
		title: "Vacation · 16.7%",
		detail: "₹6,250.00 a month to make March",
	},
	{
		id: "e",
		icon: "shield",
		color: "blue",
		title: "Emergency fund · 10.0%",
		detail: "₹90,000.00 to go",
	},
];
const VACATION = "Vacation · 16.7%, ₹6,250.00 a month to make March";
const FUND = "Emergency fund · 10.0%, ₹90,000.00 to go";

function setup(props: Partial<GoalPickerProps> = {}) {
	const onChange = vi.fn();
	render(
		<GoalPicker
			choices={CHOICES}
			value={null}
			onChange={onChange}
			{...props}
		/>,
	);
	return { onChange, user: userEvent.setup() };
}
const radio = (name: string) => screen.getByRole("radio", { name });
const tile = (name: string) => radio(name).closest("label")!;

describe("GoalPicker (BR-F03-51)", () => {
	test("is a group named Goal, each choice read as its name, percent and line", () => {
		setup();
		expect(screen.getByRole("radiogroup", { name: "Goal" })).toBeVisible();
		expect(screen.getByText("Goal")).toBeVisible();
		expect(screen.getAllByRole("radio")).toEqual([radio(VACATION), radio(FUND)]);
		expect(tile(VACATION).querySelector(".lucide-plane")).not.toBeNull();
		expect(tile(FUND).querySelector(".lucide-shield")).not.toBeNull();
	});

	test("the chosen one is checked, in its Goal's color", () => {
		setup({ value: "e" });
		expect(radio(FUND)).toBeChecked();
		expect(radio(VACATION)).not.toBeChecked();
		expect(tile(FUND).closest("[style]")).toHaveStyle({
			"--tile": "var(--goal-blue)",
		});
	});

	test("a press chooses, and so does an arrow key from the chosen one", async () => {
		const { user, onChange } = setup({ value: "v" });
		await user.click(tile(FUND));
		expect(onChange).toHaveBeenLastCalledWith("e");
		await user.click(document.body);
		await user.tab();
		expect(radio(VACATION)).toHaveFocus();
		await user.keyboard("{ArrowDown}");
		expect(onChange).toHaveBeenCalledTimes(2);
		expect(onChange).toHaveBeenLastCalledWith("e");
	});

	test("with a Goal that is not offered, none is checked and Tab still reaches them", async () => {
		const { user } = setup({ value: "gone" });
		for (const each of screen.getAllByRole("radio"))
			expect(each).not.toBeChecked();
		await user.tab();
		expect(radio(VACATION)).toHaveFocus();
	});

	test("an error is read out with the group, which is marked invalid", () => {
		setup({ error: "Choose a Goal." });
		const group = screen.getByRole("radiogroup");
		expect(group).toHaveAttribute("aria-invalid", "true");
		expect(group).toHaveAccessibleDescription("Choose a Goal.");
	});

	test("disabled, nothing can be chosen", async () => {
		const { user, onChange } = setup({ isDisabled: true });
		expect(radio(FUND)).toBeDisabled();
		await user.click(tile(FUND));
		expect(onChange).not.toHaveBeenCalled();
	});

	test("takes the caller's classes", () => {
		setup({ className: "mt-4" });
		expect(screen.getByRole("radiogroup")).toHaveClass("mt-4", "flex-col");
	});
});

test("each tile's mark is small, in its Goal's color", () => {
	setup();
	const mark = tile(FUND).querySelector(".lucide-shield")!.parentElement!;
	expect(mark).toHaveClass("size-7");
	expect(mark.style.color).toBe("var(--goal-blue)");
});
