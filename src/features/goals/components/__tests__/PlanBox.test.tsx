import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { PlanBox } from "../PlanBox";
import { draw } from "./draw";

test("its lead is strong, and the rest follows it", () => {
	const { container } = draw(
		<PlanBox
			lead="Behind."
			rest="Add more."
		/>,
	);
	expect(container.querySelector("p")?.textContent).toBe("Behind. Add more.");
	expect(screen.getByText("Behind.").tagName).toBe("STRONG");
	expect(screen.queryByRole("button")).toBeNull();
});

test("without a lead nothing is strong", () => {
	const { container } = draw(
		<PlanBox
			lead=""
			rest="No date set."
		/>,
	);
	expect(container.querySelector("strong")).toBeNull();
	expect(container.querySelector("p")).toHaveTextContent("No date set.");
});

test("its button acts, as a small one in the line of the words", async () => {
	const onPress = vi.fn();
	const { user } = draw(
		<PlanBox
			lead=""
			rest="No date set."
			action={{ label: "Set a date", onPress }}
		/>,
	);
	const button = screen.getByRole("button", { name: "Set a date" });
	expect(button).toHaveClass("h-8", "text-accent", "border-transparent", "-ms-3");
	await user.click(button);
	expect(onPress).toHaveBeenCalledOnce();
});
