import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { RenameDialog, type RenameDialogProps } from "../RenameDialog";

const check: RenameDialogProps["check"] = (text) => {
	const name = text.trim();
	return (
		name === "" ? { ok: false, message: "Enter a name." }
		: name.length > 5 ? { ok: false, message: "Too long." }
		: { ok: true, name }
	);
};

function show(props: Partial<RenameDialogProps> = {}) {
	const onSave = vi.fn();
	const onClose = vi.fn();
	render(
		<RenameDialog
			title="Rename view"
			name="Old"
			check={check}
			onSave={onSave}
			onClose={onClose}
			{...props}
		/>,
	);
	const dialog = screen.getByRole("dialog", { name: "Rename view" });
	return { onSave, onClose, dialog, user: userEvent.setup() };
}
const field = (dialog: HTMLElement) =>
	within(dialog).getByRole("textbox", { name: "Name" });
const save = (dialog: HTMLElement) =>
	within(dialog).getByRole("button", { name: "Save" });

describe("RenameDialog (BR-F03-69, BR-F08-28)", () => {
	test("is a dialog with the name in a field, focused, and a form named like it", () => {
		const { dialog } = show();
		expect(field(dialog)).toHaveValue("Old");
		expect(field(dialog)).toHaveFocus();
		expect(
			within(dialog).getByRole("form", { name: "Rename view" }),
		).toBeVisible();
	});

	test("Save sends the trimmed name, then closes", async () => {
		const { dialog, onSave, onClose, user } = show();
		await user.clear(field(dialog));
		await user.type(field(dialog), "  New  ");
		await user.click(save(dialog));
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSave).toHaveBeenCalledExactlyOnceWith("New");
	});

	test("Enter saves", async () => {
		const { dialog, onSave, user } = show();
		await user.clear(field(dialog));
		await user.type(field(dialog), "New{Enter}");
		await waitFor(() => expect(onSave).toHaveBeenCalledWith("New"));
	});

	test("the same name closes with nothing saved", async () => {
		const { dialog, onSave, onClose, user } = show();
		await user.click(save(dialog));
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSave).not.toHaveBeenCalled();
	});

	test("the same name after trimming closes with nothing saved", async () => {
		const { dialog, onSave, onClose, user } = show();
		await user.type(field(dialog), "  ");
		await user.click(save(dialog));
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSave).not.toHaveBeenCalled();
	});

	test("a name that fails the check shows its message and saves nothing, focus on the field", async () => {
		const { dialog, onSave, onClose, user } = show();
		await user.clear(field(dialog));
		await user.click(save(dialog));
		await waitFor(() =>
			expect(field(dialog)).toHaveAccessibleDescription("Enter a name."),
		);
		await waitFor(() => expect(field(dialog)).toHaveFocus());
		expect(onSave).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("after a refusal the check runs again on each change", async () => {
		const { dialog, user } = show();
		await user.clear(field(dialog));
		await user.click(save(dialog));
		await waitFor(() =>
			expect(field(dialog)).toHaveAccessibleDescription("Enter a name."),
		);
		await user.type(field(dialog), "abcdefg");
		await waitFor(() =>
			expect(field(dialog)).toHaveAccessibleDescription("Too long."),
		);
		await user.clear(field(dialog));
		await user.type(field(dialog), "ok");
		await waitFor(() =>
			expect(field(dialog)).not.toHaveAttribute("aria-invalid"),
		);
	});

	test("Cancel closes with nothing saved", async () => {
		const { dialog, onSave, onClose, user } = show();
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSave).not.toHaveBeenCalled();
	});

	test("Escape closes it", async () => {
		const { onClose, user } = show();
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalled();
	});

	test("a save that answers 'stay' keeps the dialog open as it is", async () => {
		const { dialog, onClose, user } = show({
			onSave: async () => "stay" as const,
		});
		await user.clear(field(dialog));
		await user.type(field(dialog), "New");
		await user.click(save(dialog));
		await waitFor(() =>
			expect(save(dialog)).not.toHaveAttribute("aria-disabled", "true"),
		);
		expect(onClose).not.toHaveBeenCalled();
		expect(field(dialog)).toHaveValue("New");
	});

	test("a refusal of the name shows under the field, takes focus, and typing takes it away", async () => {
		const { dialog, onClose, user } = show({
			onSave: async () => ({
				field: "You already have a view with this name.",
			}),
		});
		await user.clear(field(dialog));
		await user.type(field(dialog), "Tak");
		await user.click(save(dialog));
		await waitFor(() =>
			expect(field(dialog)).toHaveAccessibleDescription(
				"You already have a view with this name.",
			),
		);
		await waitFor(() => expect(field(dialog)).toHaveFocus());
		expect(onClose).not.toHaveBeenCalled();
		await user.type(field(dialog), "!");
		expect(field(dialog)).not.toHaveAttribute("aria-invalid");
	});

	test("a refusal of the save shows in the dialog and typing takes it away", async () => {
		const { dialog, user } = show({
			onSave: async () => ({
				alert: "This view changed on another device. Try again.",
			}),
		});
		await user.clear(field(dialog));
		await user.type(field(dialog), "New");
		await user.click(save(dialog));
		expect(
			await within(dialog).findByText(
				"This view changed on another device. Try again.",
			),
		).toBeVisible();
		await user.type(field(dialog), "x");
		expect(
			within(dialog).queryByText(
				"This view changed on another device. Try again.",
			),
		).toBeNull();
	});

	test("only one save is out at a time, Enter twice included", async () => {
		let finish: () => void = () => {};
		const onSave = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const { dialog, onClose, user } = show({ onSave });
		await user.clear(field(dialog));
		await user.type(field(dialog), "New{Enter}");
		await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
		await user.keyboard("{Enter}");
		finish();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSave).toHaveBeenCalledOnce();
	});

	test("while it saves, the field and Cancel are disabled and Save is pending", async () => {
		let finish: () => void = () => {};
		const { dialog, user } = show({
			onSave: () =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		});
		await user.clear(field(dialog));
		await user.type(field(dialog), "New");
		await user.click(save(dialog));
		await waitFor(() => expect(field(dialog)).toBeDisabled());
		expect(
			within(dialog).getByRole("button", { name: "Cancel" }),
		).toHaveAttribute("aria-disabled", "true");
		finish();
	});

	test("a caller's own pending state disables it the same way", () => {
		const { dialog } = show({ isPending: true });
		expect(field(dialog)).toBeDisabled();
	});

	test("offline, Save is disabled and the note shows", async () => {
		const { dialog, onSave, user } = show({
			isOffline: true,
			offlineNote: "You are offline. Connect to save.",
		});
		expect(
			within(dialog).getByText("You are offline. Connect to save."),
		).toBeVisible();
		expect(save(dialog)).toHaveAttribute("aria-disabled", "true");
		await user.clear(field(dialog));
		await user.type(field(dialog), "New{Enter}");
		expect(onSave).not.toHaveBeenCalled();
	});

	test("with no note, offline says nothing but still cannot save", () => {
		const { dialog } = show({ isOffline: true });
		expect(within(dialog).queryByText(/offline/i)).toBeNull();
		expect(save(dialog)).toHaveAttribute("aria-disabled", "true");
	});

	test("takes a className", () => {
		render(
			<RenameDialog
				title="Rename view"
				name="Old"
				check={check}
				onSave={() => {}}
				onClose={() => {}}
				className="probe"
			/>,
		);
		expect(screen.getByRole("dialog").closest(".probe")).not.toBeNull();
	});
});

describe("the frame and the save", () => {
	test("is a small dialog with a quiet Cancel", () => {
		const { dialog } = show();
		expect(dialog.parentElement).toHaveClass("max-w-120");
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveClass(
			"bg-page",
			"border-line-strong",
		);
	});

	test("the browser neither checks the form nor sends it", () => {
		const { dialog } = show();
		const form = within(dialog).getByRole("form", { name: "Rename view" });
		expect(form).toHaveAttribute("novalidate");
		expect(field(dialog)).toHaveAttribute("name", "name");
		// `fireEvent` answers false when the default was prevented.
		expect(fireEvent.submit(form)).toBe(false);
	});

	test("two presses in the same frame save once, and the second closes nothing", async () => {
		let finish: () => void = () => {};
		const onSave = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const { dialog, onClose, user } = show({ onSave });
		await user.clear(field(dialog));
		await user.type(field(dialog), "New");
		const form = within(dialog).getByRole("form", { name: "Rename view" });
		await act(async () => {
			form.dispatchEvent(
				new Event("submit", { bubbles: true, cancelable: true }),
			);
			form.dispatchEvent(
				new Event("submit", { bubbles: true, cancelable: true }),
			);
		});
		await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(onClose).not.toHaveBeenCalled();
		finish();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});

	test("Save shows it is saving", async () => {
		let finish: () => void = () => {};
		const { dialog, user } = show({
			onSave: () =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		});
		await user.type(field(dialog), "er");
		await user.click(save(dialog));
		await waitFor(() =>
			expect(
				within(dialog)
					.getByRole("button", { name: /Save/ })
					.querySelector(".animate-spin"),
			).not.toBeNull(),
		);
		finish();
	});

	test.each([
		[{ field: "That name is taken." }, "That name is taken."],
		[{ alert: "Could not save." }, "Could not save."],
	])(
		"saving again takes the last refusal away at once (%o)",
		async (refusal, message) => {
			let finish: () => void = () => {};
			const onSave = vi
				.fn<RenameDialogProps["onSave"]>()
				.mockResolvedValueOnce(refusal)
				.mockImplementationOnce(
					() =>
						new Promise<void>((resolve) => {
							finish = resolve;
						}),
				);
			const { dialog, onClose, user } = show({ onSave });
			await user.type(field(dialog), "er");
			await user.click(save(dialog));
			expect(await within(dialog).findByText(message)).toBeInTheDocument();
			await user.click(save(dialog));
			await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
			await waitFor(() =>
				expect(within(dialog).queryByText(message)).toBeNull(),
			);
			finish();
			await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		},
	);
});
