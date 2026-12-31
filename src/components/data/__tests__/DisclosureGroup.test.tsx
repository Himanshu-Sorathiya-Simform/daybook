import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { DisclosureGroup, type DisclosureGroupProps } from "../DisclosureGroup";

function setup(props: Partial<DisclosureGroupProps> = {}) {
	const onOpenChange = vi.fn();
	render(
		<DisclosureGroup
			label="Ended · 8"
			isOpen={false}
			onOpenChange={onOpenChange}
			{...props}
		>
			<p>Old plan</p>
		</DisclosureGroup>,
	);
	return { onOpenChange, user: userEvent.setup() };
}

describe("DisclosureGroup", () => {
	test("closed, it says so and hides its rows", () => {
		setup();
		expect(screen.getByRole("button", { name: "Ended · 8" })).toHaveAttribute(
			"aria-expanded",
			"false",
		);
		expect(screen.getByText("Old plan")).not.toBeVisible();
	});

	test("open, it says so and shows them", () => {
		setup({ isOpen: true });
		expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "true");
		expect(screen.getByText("Old plan")).toBeVisible();
	});

	test("a press asks for the other state, by mouse and by keyboard", async () => {
		const { user, onOpenChange } = setup();
		await user.click(screen.getByRole("button"));
		screen.getByRole("button").focus();
		await user.keyboard("{Enter}");
		await user.keyboard(" ");
		expect(onOpenChange.mock.calls).toEqual([[true], [true], [true]]);
	});

	test("an open one asks to close", async () => {
		const { user, onOpenChange } = setup({ isOpen: true });
		await user.click(screen.getByRole("button"));
		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
	});

	test("the aside is read apart from the label", () => {
		setup({ aside: "Newest first" });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Ended · 8 Newest first",
		);
	});

	test.each([null, false, ""])("an aside of %j leaves only the label", (aside) => {
		setup({ aside });
		expect(screen.getByRole("button")).toHaveAccessibleName("Ended · 8");
	});
});
