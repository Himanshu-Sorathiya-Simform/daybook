import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { goalItem } from "@/lib/goals/__tests__/fixtures";
import { useGoalShortcuts } from "../useGoalShortcuts";

const VACATION = goalItem("vacation");

type Options = Parameters<typeof useGoalShortcuts>[0];

function Page(props: Options) {
	useGoalShortcuts(props);
	return <input aria-label="Search" />;
}

function setup({
	goal = VACATION,
	isCovered = false,
}: Partial<Pick<Options, "goal" | "isCovered">> = {}) {
	const handlers = { onEdit: vi.fn(), onClear: vi.fn() };
	render(
		<Page
			goal={goal}
			isCovered={isCovered}
			{...handlers}
		/>,
	);
	return { ...handlers, user: userEvent.setup() };
}

describe("the selected Goal's keys (BR-F06-39)", () => {
	test("E edits it, Escape clears it", async () => {
		const { user, onEdit, onClear } = setup();
		await user.keyboard("e");
		expect(onEdit).toHaveBeenCalledExactlyOnceWith(VACATION);
		await user.keyboard("{Escape}");
		expect(onClear).toHaveBeenCalledOnce();
	});

	test("a held E acts once (D-673)", async () => {
		const { user, onEdit } = setup();
		await user.keyboard("{e>3/}");
		expect(onEdit).toHaveBeenCalledOnce();
		await user.keyboard("e");
		expect(onEdit).toHaveBeenCalledTimes(2);
	});

	test.each([
		["locked", goalItem("vacation", { item: { locked: true } })],
		["completed", goalItem("vacation", { item: { state: "completed" } })],
		["archived", goalItem("vacation", { item: { state: "archived" } })],
	])("a %s Goal has Escape alone", async (_name, goal) => {
		const { user, onEdit, onClear } = setup({ goal });
		await user.keyboard("e{Escape}");
		expect(onEdit).not.toHaveBeenCalled();
		expect(onClear).toHaveBeenCalledOnce();
	});

	test.each([
		["nothing is selected", { goal: null }],
		["a dialog or the conflict view is up", { isCovered: true }],
	])("while %s neither acts", async (_name, options) => {
		const { user, onEdit, onClear } = setup(options);
		await user.keyboard("e{Escape}");
		expect(onEdit).not.toHaveBeenCalled();
		expect(onClear).not.toHaveBeenCalled();
	});

	test("typing in a text field is typing", async () => {
		const { user, onEdit, onClear } = setup();
		await user.click(screen.getByRole("textbox", { name: "Search" }));
		await user.keyboard("e{Escape}");
		expect(onEdit).not.toHaveBeenCalled();
		expect(onClear).not.toHaveBeenCalled();
	});
});
