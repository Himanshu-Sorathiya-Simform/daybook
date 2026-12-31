import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { conflictRows, fieldsOf } from "../../lib/conflict";
import { IN_LOCALE, subscriptionItem } from "../../lib/__tests__/fixtures";
import { ConflictDialog, type ConflictDialogProps } from "../ConflictDialog";

const NETFLIX = fieldsOf(subscriptionItem("netflix"));
/** The user's 799.00 beside the 649.00 saved now. */
const ROWS = conflictRows({ ...NETFLIX, amountMinor: 79900 }, NETFLIX, IN_LOCALE);

function setup(props: Partial<ConflictDialogProps> = {}) {
	const handlers = {
		onOpenChange: vi.fn(),
		onKeepMine: vi.fn(),
		onKeepTheirs: vi.fn(),
	};
	render(
		<ConflictDialog
			isOpen
			rows={ROWS}
			keepMineLine="What Keep mine does."
			{...handlers}
			{...props}
		/>,
	);
	return { ...handlers, user: userEvent.setup() };
}

const button = (name: string) => screen.getByRole("button", { name });

describe("ConflictDialog (BR-F05-34)", () => {
	test("is titled This Subscription changed on another device, with its intro and line", () => {
		setup();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"This Subscription changed on another device",
		);
		expect(
			screen.getByText(
				"Your version and the saved one are side by side, with the differences marked.",
			),
		).toBeVisible();
		expect(screen.getByText("What Keep mine does.")).toBeVisible();
	});

	test("has Field, Yours and Saved now as its columns, the first one narrower", () => {
		setup();
		const heads = screen.getAllByRole("columnheader");
		expect(heads.map((each) => each.textContent)).toEqual([
			"Field",
			"Yours",
			"Saved now",
		]);
		expect(heads[0]).toHaveClass("w-[26%]");
		expect(screen.getByRole("table")).toHaveClass("figures");
	});

	test("a row per value, the user's beside the saved one, only what differs marked", () => {
		setup();
		const rows = screen.getAllByRole("row").slice(1);
		expect(
			rows.map((row) => within(row).getByRole("rowheader").textContent),
		).toEqual([
			"Name",
			"AmountDiffers",
			"How often",
			"Category",
			"Started on",
			"Ends",
			"Pause",
			"Note",
			"Skipped",
		]);
		expect(
			within(rows[1]!)
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual(["₹799.00", "₹649.00"]);
		expect(rows[1]).toHaveAttribute("data-differs", "true");
		expect(rows[0]).not.toHaveAttribute("data-differs");
	});

	test("Keep mine and Keep theirs each do their own", async () => {
		const { user, onKeepMine, onKeepTheirs } = setup();
		await user.click(button("Keep theirs"));
		expect(onKeepTheirs).toHaveBeenCalledOnce();
		expect(onKeepMine).not.toHaveBeenCalled();
		await user.click(button("Keep mine"));
		expect(onKeepMine).toHaveBeenCalledOnce();
	});

	test("for a delete the choices read Delete anyway and Keep it", async () => {
		const { user, onKeepMine, onKeepTheirs } = setup({ isDelete: true });
		expect(
			screen.getByText(
				"It changed after you chose to delete it. Delete it anyway, or keep it as it is saved now.",
			),
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Keep mine" }),
		).not.toBeInTheDocument();
		await user.click(button("Keep it"));
		expect(onKeepTheirs).toHaveBeenCalledOnce();
		await user.click(button("Delete anyway"));
		expect(onKeepMine).toHaveBeenCalledOnce();
	});

	test("Escape closes it without a choice", async () => {
		const { user, onOpenChange, onKeepMine, onKeepTheirs } = setup();
		await user.keyboard("{Escape}");
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(onKeepMine).not.toHaveBeenCalled();
		expect(onKeepTheirs).not.toHaveBeenCalled();
	});

	test("while Keep mine is sent the choices wait, and so does closing", async () => {
		const { user, onOpenChange, onKeepMine, onKeepTheirs } = setup({
			isPending: true,
		});
		await user.click(button("Keep theirs"));
		await user.click(screen.getByRole("button", { name: /Keep mine/ }));
		await user.keyboard("{Escape}");
		expect(onKeepTheirs).not.toHaveBeenCalled();
		expect(onKeepMine).not.toHaveBeenCalled();
		expect(onOpenChange).not.toHaveBeenCalled();
	});

	test("closed, it shows nothing", () => {
		setup({ isOpen: false });
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	test("takes the caller's classes", () => {
		setup({ className: "extra" });
		expect(document.querySelector(".extra")).not.toBeNull();
	});
});
