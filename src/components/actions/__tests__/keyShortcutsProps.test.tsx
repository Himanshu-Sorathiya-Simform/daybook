import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button as AriaButton } from "react-aria-components";
import { describe, expect, test, vi } from "vitest";

import { keyShortcutsProps } from "../keyShortcutsProps";

describe("keyShortcutsProps (D-674)", () => {
	test("with no keys changes nothing, so the button renders as usual", () => {
		expect(keyShortcutsProps(undefined)).toEqual({});
	});

	test("puts the keys on the button React Aria renders", () => {
		render(<AriaButton {...keyShortcutsProps("Alt+N")}>Add</AriaButton>);
		expect(screen.getByRole("button", { name: "Add" })).toHaveAttribute(
			"aria-keyshortcuts",
			"Alt+N",
		);
	});

	test("the button keeps everything else: its id, class and presses", async () => {
		const onPress = vi.fn();
		render(
			<AriaButton
				{...keyShortcutsProps("N")}
				id="add"
				className="probe"
				onPress={onPress}
			>
				Add
			</AriaButton>,
		);
		const button = screen.getByRole("button", { name: "Add" });
		expect(button).toHaveAttribute("id", "add");
		expect(button).toHaveClass("probe");
		await userEvent.setup().click(button);
		expect(onPress).toHaveBeenCalledOnce();
	});
});
