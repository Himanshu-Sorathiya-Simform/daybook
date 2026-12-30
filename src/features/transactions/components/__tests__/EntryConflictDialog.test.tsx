import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { goalItem } from "@/lib/goals/__tests__/fixtures";
import { goalRow, row } from "../../lib/__tests__/fixtures";
import { CONFLICT_TEXT, keepMineLine } from "../../lib/conflict";
import type { EntryLocale, EntryValues } from "../../lib/entry";
import {
	EntryConflictDialog,
	type EntryConflictDialogProps,
} from "../EntryConflictDialog";

const LOCALE: EntryLocale = {
	currency: "INR",
	numberLocale: "en-IN",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
};

const VALUES: EntryValues = {
	type: "expense",
	amount: "700",
	goal: null,
	payee: "Swiggy",
	category: "food",
	date: "2026-10-19",
	time: "16:45",
	description: "",
	note: "",
};

function setup(props: Partial<EntryConflictDialogProps> = {}) {
	const editing = row();
	const handlers = {
		onClose: vi.fn(),
		onKeepMine: vi.fn(),
		onKeepTheirs: vi.fn(),
	};
	const { unmount } = render(
		<EntryConflictDialog
			editing={editing}
			conflict={{
				current: row({ amountMinor: 99900, version: 2 }),
				change: { amountMinor: 70000, currency: "INR" },
			}}
			values={VALUES}
			start={VALUES}
			locale={LOCALE}
			today="2026-11-02"
			goals={undefined}
			isPending={false}
			{...handlers}
			{...props}
		/>,
	);
	return { ...handlers, unmount, user: userEvent.setup() };
}

describe("EntryConflictDialog (BR-F03-24, BR-F03-78)", () => {
	test("shows the user's change beside the row as it is saved now", () => {
		setup();
		expect(screen.getByRole("dialog")).toBeVisible();
		expect(screen.getByText(CONFLICT_TEXT.mine)).toBeVisible();
		expect(screen.getByText(CONFLICT_TEXT.theirs)).toBeVisible();
	});

	test("says what Keep mine does", () => {
		setup();
		expect(screen.getByText(keepMineLine(["amount"]))).toBeVisible();
	});

	test("Keep mine and Keep theirs report their choice", async () => {
		const { user, onKeepMine, onKeepTheirs } = setup();
		await user.click(
			screen.getByRole("button", { name: CONFLICT_TEXT.keepMine }),
		);
		expect(onKeepMine).toHaveBeenCalledOnce();
		await user.click(
			screen.getByRole("button", { name: CONFLICT_TEXT.keepTheirs }),
		);
		expect(onKeepTheirs).toHaveBeenCalledOnce();
	});

	test("closing without a choice goes back to the dialog", async () => {
		const { user, onClose } = setup();
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("names the Goal the edit moves it to from the list, and None once that is gone", () => {
		const fund = goalItem("emergencyFund");
		const moved = {
			editing: goalRow(),
			conflict: {
				current: goalRow({ version: 2 }),
				change: { goalId: fund.id },
			},
		};
		const { unmount } = setup({
			...moved,
			goals: { items: [goalItem("vacation"), fund] },
		});
		const goalLine = () => screen.getByRole("row", { name: /^Goal/ });
		expect(goalLine()).toHaveTextContent(/Emergency fund.*Vacation/);
		expect(screen.getByText(keepMineLine(["goal"]))).toBeVisible();
		unmount();
		setup({ ...moved, goals: { items: [] } });
		expect(goalLine()).toHaveTextContent(/None.*Vacation/);
	});
});

test("while a choice is being saved, neither choice can be pressed again", async () => {
	const { user, onKeepMine, onKeepTheirs } = setup({ isPending: true });
	for (const name of [CONFLICT_TEXT.keepMine, CONFLICT_TEXT.keepTheirs])
		await user.click(screen.getByRole("button", { name: new RegExp(name) }));
	expect(onKeepMine).not.toHaveBeenCalled();
	expect(onKeepTheirs).not.toHaveBeenCalled();
});
