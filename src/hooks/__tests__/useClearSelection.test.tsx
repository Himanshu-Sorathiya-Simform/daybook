import { getHotkeyManager } from "@tanstack/react-hotkeys";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";

import { useClearSelection } from "../useClearSelection";

function Page({ enabled, onClear }: { enabled: boolean; onClear: () => void }) {
	useClearSelection({ enabled, group: "Goals", onClear });
	return (
		<>
			<input aria-label="Search" />
			<button onKeyDown={(event) => event.preventDefault()}>Menu</button>
		</>
	);
}

function setup(enabled = true) {
	const onClear = vi.fn();
	render(
		<Page
			enabled={enabled}
			onClear={onClear}
		/>,
	);
	return { onClear, user: userEvent.setup() };
}

test("Escape clears, once a press, and no other key does", async () => {
	const { user, onClear } = setup();
	await user.keyboard("e{Enter}{Delete}{ArrowDown}");
	expect(onClear).not.toHaveBeenCalled();
	await user.keyboard("{Escape}");
	expect(onClear).toHaveBeenCalledOnce();
});

test("with nothing to clear it rests", async () => {
	const { user, onClear } = setup(false);
	await user.keyboard("{Escape}");
	expect(onClear).not.toHaveBeenCalled();
});

test("a text field keeps its own Escape", async () => {
	const { user, onClear } = setup();
	await user.click(screen.getByRole("textbox", { name: "Search" }));
	await user.keyboard("{Escape}");
	expect(onClear).not.toHaveBeenCalled();
});

test("an Escape something else already used is left alone", async () => {
	const { user, onClear } = setup();
	screen.getByRole("button", { name: "Menu" }).focus();
	await user.keyboard("{Escape}");
	expect(onClear).not.toHaveBeenCalled();
});

test("it is listed by name under its page", () => {
	setup();
	const listed = [...getHotkeyManager().registrations.state.values()].map(
		(each) => each.options.meta,
	);
	expect(listed).toContainEqual({
		name: "Clear the selection",
		group: "Goals",
	});
});
