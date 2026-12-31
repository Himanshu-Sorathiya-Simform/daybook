import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { CustomizeBar, type CustomizeBarProps } from "../CustomizeBar";

function show(props: Partial<CustomizeBarProps> = {}) {
	const handlers = {
		onShow: vi.fn(),
		onRename: vi.fn(),
		onDelete: vi.fn(),
		onReset: vi.fn(),
		onCancel: vi.fn(),
		onDone: vi.fn(),
	};
	const view = render(
		<CustomizeBar
			name="Budget watch"
			hidden={[]}
			offline={false}
			focusTitle={0}
			{...handlers}
			{...props}
		/>,
	);
	return { ...handlers, ...view, user: userEvent.setup() };
}

describe("the Customize bar (BR-F08-25, AC-F08-35)", () => {
	test("names the view it edits and says how", () => {
		show();
		expect(screen.getByText("Editing “Budget watch”")).toBeVisible();
		expect(
			screen.getByText(
				"Move with the arrows, size with ⅓ ½ ⅔ Full, hide with ×.",
			),
		).toBeVisible();
		expect(
			screen.getByRole("region", { name: "Editing “Budget watch”" }),
		).toBeVisible();
	});

	test("says how to leave: Done keeps the changes, Cancel discards them", () => {
		show();
		expect(
			screen.getByText("Done keeps your changes. Cancel discards them."),
		).toBeVisible();
	});

	test("stays at the top of the screen while the page scrolls, from a wide window", () => {
		show();
		expect(screen.getByRole("region")).toHaveClass(
			"md:sticky",
			"md:top-2",
			"z-30",
		);
	});

	test("focus starts on its title since the Customize button it replaces is gone", () => {
		show();
		expect(screen.getByText("Editing “Budget watch”")).toHaveFocus();
	});

	test("has Rename, Delete, Reset to default, Cancel and Done", () => {
		show();
		for (const name of [
			"Rename",
			"Delete",
			"Reset to default",
			"Cancel",
			"Done",
		])
			expect(screen.getByRole("button", { name })).toBeVisible();
	});

	test("Done is the last of them", () => {
		show();
		const buttons = screen.getAllByRole("button");
		expect(buttons.at(-1)).toHaveAccessibleName("Done");
	});

	test("Cancel is just before Done, and reports once", async () => {
		const { onCancel, onDone, user } = show();
		const buttons = screen.getAllByRole("button");
		expect(buttons.at(-2)).toHaveAccessibleName("Cancel");
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onCancel).toHaveBeenCalledOnce();
		expect(onDone).not.toHaveBeenCalled();
	});

	test("Done reports once", async () => {
		const { onDone, user } = show();
		await user.click(screen.getByRole("button", { name: "Done" }));
		expect(onDone).toHaveBeenCalledOnce();
	});

	test("takes a className", () => {
		show({ className: "probe" });
		expect(screen.getByRole("region")).toHaveClass("probe");
	});
});

describe("focus on the title (D-659, D-669)", () => {
	const title = () => screen.getByText("Editing “Budget watch”");

	test("starts there when the bar opens", () => {
		show();
		expect(title()).toHaveFocus();
	});

	test("goes back there when focusTitle changes, as after a widget is hidden", async () => {
		const { rerender, user } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.keyboard("{Escape}");
		screen.getByRole("button", { name: "Done" }).focus();
		expect(title()).not.toHaveFocus();
		rerender(
			<CustomizeBar
				name="Budget watch"
				hidden={[]}
				offline={false}
				focusTitle={1}
				onShow={vi.fn()}
				onRename={vi.fn()}
				onDelete={vi.fn()}
				onReset={vi.fn()}
				onCancel={vi.fn()}
				onDone={vi.fn()}
			/>,
		);
		expect(title()).toHaveFocus();
	});

	test("does not take focus again when a render brings the same value", () => {
		const props = {
			name: "Budget watch",
			hidden: [],
			offline: false,
			focusTitle: 2,
			onShow: vi.fn(),
			onRename: vi.fn(),
			onDelete: vi.fn(),
			onReset: vi.fn(),
			onCancel: vi.fn(),
			onDone: vi.fn(),
		};
		const { rerender } = render(<CustomizeBar {...props} />);
		screen.getByRole("button", { name: "Done" }).focus();
		rerender(<CustomizeBar {...props} />);
		expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
	});
});

describe("the chips for hidden widgets (BR-F08-25)", () => {
	const hidden = [
		{ id: "investments", title: "Investments" },
		{ id: "goals", title: "Goals" },
	];

	test("there is none without a hidden widget", () => {
		show();
		expect(screen.queryByRole("button", { name: /^\+ / })).toBeNull();
	});

	test("each hidden widget has a + chip, which shows it again", async () => {
		const { onShow, user } = show({ hidden });
		expect(screen.getByRole("button", { name: "+ Investments" })).toBeVisible();
		await user.click(screen.getByRole("button", { name: "+ Goals" }));
		expect(onShow).toHaveBeenCalledExactlyOnceWith("goals");
	});

	test("focus goes back to the title, since the chip leaves", async () => {
		const { user } = show({ hidden });
		await user.click(screen.getByRole("button", { name: "+ Goals" }));
		expect(screen.getByText("Editing “Budget watch”")).toHaveFocus();
	});
});

describe("Rename (BR-F08-28, D-657)", () => {
	test("opens the same dialog Transactions' views use, with the name", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const dialog = screen.getByRole("dialog", { name: "Rename view" });
		expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue(
			"Budget watch",
		);
	});

	test("saving the trimmed name reports it and closes the dialog", async () => {
		const { user, onRename } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const dialog = screen.getByRole("dialog", { name: "Rename view" });
		const field = within(dialog).getByRole("textbox", { name: "Name" });
		await user.clear(field);
		await user.type(field, "  Weekly  ");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(onRename).toHaveBeenCalledExactlyOnceWith("Weekly");
	});

	test("an empty name shows Enter a name for this view. and saves nothing", async () => {
		const { user, onRename } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const dialog = screen.getByRole("dialog", { name: "Rename view" });
		await user.clear(within(dialog).getByRole("textbox", { name: "Name" }));
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(
				within(dialog).getByRole("textbox", { name: "Name" }),
			).toHaveAccessibleDescription("Enter a name for this view."),
		);
		expect(onRename).not.toHaveBeenCalled();
	});

	test("a blank name is empty too", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const dialog = screen.getByRole("dialog", { name: "Rename view" });
		const field = within(dialog).getByRole("textbox", { name: "Name" });
		await user.clear(field);
		await user.type(field, "    ");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(field).toHaveAccessibleDescription("Enter a name for this view."),
		);
	});

	test("41 characters show Use 40 characters or fewer., and 40 are saved", async () => {
		const { user, onRename } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const dialog = screen.getByRole("dialog", { name: "Rename view" });
		const field = within(dialog).getByRole("textbox", { name: "Name" });
		await user.clear(field);
		await user.click(field);
		await user.paste("a".repeat(41));
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(field).toHaveAccessibleDescription("Use 40 characters or fewer."),
		);
		expect(onRename).not.toHaveBeenCalled();
		await user.clear(field);
		await user.click(field);
		await user.paste("b".repeat(40));
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onRename).toHaveBeenCalledWith("b".repeat(40)));
	});

	test("the same name closes it and reports nothing", async () => {
		const { user, onRename } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.click(
			within(screen.getByRole("dialog", { name: "Rename view" })).getByRole(
				"button",
				{ name: "Save" },
			),
		);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(onRename).not.toHaveBeenCalled();
	});

	test("Cancel closes it", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.click(
			within(screen.getByRole("dialog", { name: "Rename view" })).getByRole(
				"button",
				{ name: "Cancel" },
			),
		);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	test("is not open until asked", () => {
		show();
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});

describe("Delete (BR-F08-28)", () => {
	test("asks Delete “Budget watch”? with why, and Delete view and Cancel", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		const dialog = screen.getByRole("alertdialog", {
			name: "Delete “Budget watch”?",
		});
		expect(
			within(dialog).getByText("This view is removed on every device."),
		).toBeVisible();
		expect(
			within(dialog).getByRole("button", { name: "Delete view" }),
		).toBeVisible();
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeVisible();
	});

	test("focus starts on Cancel, so Enter never deletes by accident", async () => {
		const { user, onDelete } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		const dialog = screen.getByRole("alertdialog");
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(onDelete).not.toHaveBeenCalled();
	});

	test("Delete view closes the question as it reports, whatever the page does next", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await user.click(
			within(screen.getByRole("alertdialog")).getByRole("button", {
				name: "Delete view",
			}),
		);
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
	});

	test("Delete view reports it", async () => {
		const { user, onDelete } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await user.click(
			within(screen.getByRole("alertdialog")).getByRole("button", {
				name: "Delete view",
			}),
		);
		expect(onDelete).toHaveBeenCalledOnce();
	});

	test("Cancel keeps the view and closes the dialog", async () => {
		const { user, onDelete } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await user.click(
			within(screen.getByRole("alertdialog")).getByRole("button", {
				name: "Cancel",
			}),
		);
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(onDelete).not.toHaveBeenCalled();
	});

	test("Escape closes it without deleting", async () => {
		const { user, onDelete } = show();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await user.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(onDelete).not.toHaveBeenCalled();
	});

	test("names the view as the bar was given it", async () => {
		const { user } = show({ name: "Rent “quotes”" });
		await user.click(screen.getByRole("button", { name: "Delete" }));
		expect(
			screen.getByRole("alertdialog", { name: "Delete “Rent “quotes””?" }),
		).toBeVisible();
	});
});

describe("Reset to default (BR-F08-21)", () => {
	test("asks Reset your dashboard to the default layout?", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "Reset to default" }));
		const dialog = screen.getByRole("alertdialog", {
			name: "Reset your dashboard to the default layout?",
		});
		expect(within(dialog).getByRole("button", { name: "Reset" })).toBeVisible();
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeVisible();
	});

	test("Reset reports it and closes the dialog", async () => {
		const { user, onReset } = show();
		await user.click(screen.getByRole("button", { name: "Reset to default" }));
		await user.click(
			within(screen.getByRole("alertdialog")).getByRole("button", {
				name: "Reset",
			}),
		);
		expect(onReset).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
	});

	test("Cancel changes nothing", async () => {
		const { user, onReset } = show();
		await user.click(screen.getByRole("button", { name: "Reset to default" }));
		await user.click(
			within(screen.getByRole("alertdialog")).getByRole("button", {
				name: "Cancel",
			}),
		);
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(onReset).not.toHaveBeenCalled();
	});
});

describe("with no connection (BR-F08-22, D-667, AC-F08-20)", () => {
	// The chips are disabled for real, the buttons by aria-disabled.
	const disabled = (name: string) => {
		const button = screen.getByRole("button", { name }) as HTMLButtonElement;
		expect(
			button.disabled || button.getAttribute("aria-disabled") === "true",
		).toBe(true);
	};

	test("every control but Done rests, and the line says why", async () => {
		const { user, onCancel, onDone, onShow, onRename } = show({
			offline: true,
			hidden: [{ id: "investments", title: "Investments" }],
		});
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		expect(
			screen.queryByText(
				"Move with the arrows, size with ⅓ ½ ⅔ Full, hide with ×.",
			),
		).toBeNull();
		for (const name of [
			"+ Investments",
			"Rename",
			"Delete",
			"Reset to default",
			"Cancel",
		])
			disabled(name);
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await user.click(screen.getByRole("button", { name: "+ Investments" }));
		await user.click(screen.getByRole("button", { name: "Rename" }));
		expect(onCancel).not.toHaveBeenCalled();
		expect(onShow).not.toHaveBeenCalled();
		expect(onRename).not.toHaveBeenCalled();
		expect(screen.queryByRole("dialog")).toBeNull();
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await user.click(screen.getByRole("button", { name: "Reset to default" }));
		expect(screen.queryByRole("alertdialog")).toBeNull();
		await user.click(screen.getByRole("button", { name: "Done" }));
		expect(onDone).toHaveBeenCalledOnce();
	});

	test("Done is not disabled", () => {
		show({ offline: true });
		expect(screen.getByRole("button", { name: "Done" })).not.toHaveAttribute(
			"aria-disabled",
		);
	});

	test("online the hint shows and the controls work", async () => {
		const { user, onCancel } = show();
		expect(screen.queryByText("You are offline. Connect to save.")).toBeNull();
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onCancel).toHaveBeenCalledOnce();
	});
});

describe("its look", () => {
	test("the title takes focus from the page but is no Tab stop", () => {
		show();
		expect(screen.getByText("Editing “Budget watch”")).toHaveAttribute(
			"tabindex",
			"-1",
		);
	});

	test("its two sentences are kept apart by a space", () => {
		show();
		expect(
			screen.getByText("Done keeps your changes. Cancel discards them.")
				.parentElement?.textContent,
		).toContain("hide with ×. Done keeps");
	});

	test.each([
		["Rename", "text-accent"],
		["Delete", "border-neg"],
		["Reset", "text-accent"],
		["Cancel", "border-line-strong"],
		["Done", "bg-accent"],
	])("%s is a small button of its own kind", (name, look) => {
		show();
		expect(
			screen.getByRole("button", { name: new RegExp(`^${name}`) }),
		).toHaveClass("h-8", look);
	});
});
