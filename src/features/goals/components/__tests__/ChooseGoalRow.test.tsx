import { screen } from "@testing-library/react";
import { CheckboxGroup as AriaCheckboxGroup } from "react-aria-components";
import { expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { ChooseGoalRow } from "../ChooseGoalRow";
import { draw, markOf } from "./draw";

const VACATION = goalItem("vacation");
function show({ value = [] as string[], isDisabled = false } = {}) {
	const onChange = vi.fn();
	const view = draw(
		<AriaCheckboxGroup
			aria-label="Goals"
			value={value}
			onChange={onChange}
			isDisabled={isDisabled}
		>
			<ChooseGoalRow
				goal={VACATION}
				formats={GOLDEN_FORMATS}
			/>
		</AriaCheckboxGroup>,
	);
	const box = screen.getByRole("checkbox");
	const mark = view.container.querySelector<HTMLElement>(".size-4\\.5")!;
	return { ...view, onChange, box, mark };
}

test("one that is not chosen says it will be locked", () => {
	const { box, mark, container } = show();
	expect(box).not.toBeChecked();
	expect(box).toHaveAccessibleName(
		"Vacation ₹5,000.00 of ₹30,000.00 · last added 15 Oct Locked",
	);
	expect(mark.querySelector("svg")).toBeNull();
	expect(mark).toHaveClass("border-edge", "bg-page");
	expect(mark).not.toHaveClass("bg-accent");
	expect(mark).not.toHaveClass("border-dashed");
	expect(markOf(container, "size-7")?.style.color).toBe("var(--goal-teal)");
});

test("a chosen one is checked and stays editable", () => {
	const { box, mark } = show({ value: [VACATION.id] });
	expect(box).toBeChecked();
	expect(screen.getByText("Stays editable")).toBeVisible();
	expect(screen.queryByText("Locked")).toBeNull();
	expect(mark.querySelector("svg")).toHaveAttribute("stroke-width", "3");
	expect(mark).toHaveClass("border-accent", "bg-accent");
});

test("pressing anywhere on the row chooses it", async () => {
	const { user, onChange } = show();
	await user.click(screen.getByText("Vacation"));
	expect(onChange).toHaveBeenCalledExactlyOnceWith([VACATION.id]);
});

test("the keyboard reaches it, and its box shows the focus", async () => {
	const { user, box, mark, onChange } = show();
	expect(mark).not.toHaveClass("focus-ring");
	await user.tab();
	expect(box).toHaveFocus();
	expect(mark).toHaveClass("focus-ring");
	await user.keyboard(" ");
	expect(onChange).toHaveBeenCalledExactlyOnceWith([VACATION.id]);
});

test("one that cannot be chosen is dashed, and does nothing", async () => {
	const { user, box, mark, onChange } = show({ isDisabled: true });
	expect(box).toBeDisabled();
	expect(mark).toHaveClass("border-dashed");
	await user.click(screen.getByText("Vacation"));
	expect(onChange).not.toHaveBeenCalled();
});
