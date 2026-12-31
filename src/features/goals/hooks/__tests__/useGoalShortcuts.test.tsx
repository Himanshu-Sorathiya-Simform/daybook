import { getHotkeyManager } from "@tanstack/react-hotkeys";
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
	const handlers = {
		onAddMoney: vi.fn(),
		onTakeOut: vi.fn(),
		onEdit: vi.fn(),
		onDelete: vi.fn(),
		onClear: vi.fn(),
	};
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

	test("A adds money and T takes it out, once each however long they are held", async () => {
		const { user, onAddMoney, onTakeOut } = setup();
		await user.keyboard("{a>3/}");
		expect(onAddMoney).toHaveBeenCalledExactlyOnceWith(VACATION);
		expect(onTakeOut).not.toHaveBeenCalled();
		await user.keyboard("{t>3/}");
		expect(onTakeOut).toHaveBeenCalledExactlyOnceWith(VACATION);
		expect(onAddMoney).toHaveBeenCalledOnce();
	});

	test("with a modifier key none of them acts", async () => {
		const { user, onAddMoney, onTakeOut, onEdit } = setup();
		await user.keyboard(
			"{Control>}a{/Control}{Control>}t{/Control}{Control>}e{/Control}",
		);
		for (const handler of [onAddMoney, onTakeOut, onEdit])
			expect(handler).not.toHaveBeenCalled();
	});

	test.each([
		["locked", { locked: true }, 0, 0, 0],
		["completed", { state: "completed" }, 0, 1, 0],
		["completed, empty", { state: "completed", progressMinor: 0 }, 0, 0, 0],
		["archived", { state: "archived" }, 0, 1, 0],
		["active, empty", { progressMinor: 0 }, 1, 0, 1],
	] as const)(
		"a Goal that is %s has only the keys its panel offers",
		async (_name, item, add, take, edit) => {
			const { user, onAddMoney, onTakeOut, onEdit, onClear } = setup({
				goal: goalItem("vacation", { item }),
			});
			await user.keyboard("ate{Escape}");
			expect(onAddMoney).toHaveBeenCalledTimes(add);
			expect(onTakeOut).toHaveBeenCalledTimes(take);
			expect(onEdit).toHaveBeenCalledTimes(edit);
			expect(onClear).toHaveBeenCalledOnce();
		},
	);

	test.each([
		["nothing is selected", { goal: null }],
		["a dialog or the conflict view is up", { isCovered: true }],
	])("while %s none acts", async (_name, options) => {
		const { user, onAddMoney, onTakeOut, onEdit, onClear } = setup(options);
		await user.keyboard("ate{Escape}");
		expect(onEdit).not.toHaveBeenCalled();
		expect(onClear).not.toHaveBeenCalled();
		expect(onAddMoney).not.toHaveBeenCalled();
		expect(onTakeOut).not.toHaveBeenCalled();
	});

	test("each is listed under Goals with what it does", () => {
		setup();
		const listed = [...getHotkeyManager().registrations.state.values()]
			.map(({ options }) => [options.meta?.group, options.meta?.name])
			.filter(([group]) => group === "Goals")
			.map(([, name]) => name);
		for (const name of [
			"Add money to the selected Goal",
			"Take money out of the selected Goal",
			"Edit the selected Goal",
			"Delete the selected Goal",
		])
			expect(listed).toContain(name);
	});

	test("typing in a text field is typing", async () => {
		const { user, onAddMoney, onTakeOut, onEdit, onClear } = setup();
		await user.click(screen.getByRole("textbox", { name: "Search" }));
		await user.keyboard("ate{Escape}");
		expect(onEdit).not.toHaveBeenCalled();
		expect(onClear).not.toHaveBeenCalled();
		expect(onAddMoney).not.toHaveBeenCalled();
		expect(onTakeOut).not.toHaveBeenCalled();
	});

	test.each(["Delete", "Backspace"])(
		"%s deletes, once however long it is held",
		async (key) => {
			const { user, onDelete, onEdit } = setup();
			await user.keyboard(`{${key}>3/}`);
			expect(onDelete).toHaveBeenCalledExactlyOnceWith(VACATION);
			expect(onEdit).not.toHaveBeenCalled();
			await user.keyboard(`{${key}}`);
			expect(onDelete).toHaveBeenCalledTimes(2);
		},
	);

	test.each([
		["locked", { locked: true }],
		["completed", { state: "completed" }],
		["archived, empty", { state: "archived", progressMinor: 0 }],
	] as const)("a Goal that is %s can be deleted too", async (_name, item) => {
		const goal = goalItem("vacation", { item });
		const { user, onDelete } = setup({ goal });
		await user.keyboard("{Delete}");
		expect(onDelete).toHaveBeenCalledExactlyOnceWith(goal);
	});

	test("Delete rests with nothing selected, under a dialog, in a text field and with a modifier", async () => {
		const { user, onDelete } = setup();
		await user.keyboard("{Control>}{Delete}{/Control}{Shift>}{Delete}{/Shift}");
		await user.click(screen.getByRole("textbox", { name: "Search" }));
		await user.keyboard("{Delete}{Backspace}");
		expect(onDelete).not.toHaveBeenCalled();
	});

	test.each([{ goal: null }, { isCovered: true }])(
		"Delete rests: %o",
		async (options) => {
			const { user, onDelete } = setup(options);
			await user.keyboard("{Delete}{Backspace}");
			expect(onDelete).not.toHaveBeenCalled();
		},
	);
});
