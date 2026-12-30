import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { WriteDialog, type WriteDialogProps } from "../WriteDialog";

afterEach(() => {
	vi.restoreAllMocks();
});

const NOTE = "You are offline. Connect to save.";

function show(props: Partial<WriteDialogProps> = {}) {
	const onClose = vi.fn();
	const onConfirm = vi.fn();
	const ui = (more: Partial<WriteDialogProps> = {}) => (
		<WriteDialog
			title="Add money"
			isOpen
			onClose={onClose}
			isPending={false}
			failure={null}
			dismissLabel="Cancel"
			confirmLabel="Add"
			isReady
			onConfirm={onConfirm}
			offlineNote={NOTE}
			{...props}
			{...more}
		>
			<label>
				Amount <input />
			</label>
		</WriteDialog>
	);
	const view = render(ui());
	return {
		onClose,
		onConfirm,
		update: (more: Partial<WriteDialogProps>) => view.rerender(ui(more)),
		user: userEvent.setup(),
	};
}
const dialog = () => screen.getByRole("dialog", { name: "Add money" });
const confirm = () => screen.getByRole("button", { name: "Add" });
const dismiss = () => screen.getByRole("button", { name: "Cancel" });
const field = () => screen.getByRole("textbox", { name: "Amount" });
function goOffline() {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	act(() => {
		window.dispatchEvent(new Event("offline"));
	});
}
function goOnline() {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
	act(() => {
		window.dispatchEvent(new Event("online"));
	});
}

describe("WriteDialog", () => {
	test("is a dialog with its fields in a form named after it", () => {
		show();
		const form = within(dialog()).getByRole("form", { name: "Add money" });
		expect(form).toContainElement(field());
		expect(screen.queryByText(NOTE)).toBeNull();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("a lesser action stands first in the footer, and sends nothing", async () => {
		const onClear = vi.fn();
		const { user, onConfirm } = show({
			footerStart: (
				<button
					type="button"
					onClick={onClear}
				>
					Clear amounts
				</button>
			),
		});
		expect(
			within(dialog())
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label") ?? each.textContent),
		).toEqual(["Close", "Clear amounts", "Cancel", "Add"]);
		await user.click(screen.getByRole("button", { name: "Clear amounts" }));
		expect(onClear).toHaveBeenCalledOnce();
		expect(onConfirm).not.toHaveBeenCalled();
	});

	test("closed, it shows nothing", () => {
		show({ isOpen: false });
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	test("hands its form to the caller, to focus a field in it", () => {
		const formRef = createRef<HTMLFormElement>();
		show({ formRef });
		expect(formRef.current).toBe(screen.getByRole("form"));
	});
});

describe("confirming", () => {
	test("the button confirms once per press", async () => {
		const { user, onConfirm, onClose } = show();
		await user.click(confirm());
		expect(onConfirm).toHaveBeenCalledOnce();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("Enter in a field confirms", async () => {
		const { user, onConfirm } = show();
		await user.type(field(), "5{Enter}");
		expect(onConfirm).toHaveBeenCalledOnce();
	});

	test("not ready, neither the button nor Enter confirms", async () => {
		const { user, onConfirm } = show({ isReady: false });
		await user.click(confirm());
		await user.type(field(), "5{Enter}");
		expect(confirm()).toHaveAttribute("aria-disabled", "true");
		expect(onConfirm).not.toHaveBeenCalled();
	});

	test("once ready, it confirms", async () => {
		const { user, onConfirm, update } = show({ isReady: false });
		update({ isReady: true });
		await user.click(confirm());
		expect(onConfirm).toHaveBeenCalledOnce();
	});

	test("a submit stays inside the dialog and never reloads the page", async () => {
		const outer = vi.fn();
		document.body.addEventListener("submit", outer);
		const { user, onConfirm } = show();
		await user.click(confirm());
		document.body.removeEventListener("submit", outer);
		expect(onConfirm).toHaveBeenCalledOnce();
		// It bubbles to the listener outside React with its default prevented.
		for (const [event] of outer.mock.calls)
			expect((event as Event).defaultPrevented).toBe(true);
	});
});

describe("while the write is out", () => {
	test("the dismiss button waits, and so do Escape and the confirm button", async () => {
		const { user, onClose, onConfirm } = show({ isPending: true });
		await user.click(dismiss());
		await user.click(screen.getByRole("button", { name: /Add/ }));
		await user.keyboard("{Escape}");
		expect(onClose).not.toHaveBeenCalled();
		expect(onConfirm).not.toHaveBeenCalled();
	});
});

describe("a refusal", () => {
	test("shows its line above the fields, and goes when it is cleared", () => {
		const { update } = show({ failure: "Your change wasn't saved. Try again." });
		const line = screen.getByText("Your change wasn't saved. Try again.");
		expect(line).toBeVisible();
		expect(
			line.compareDocumentPosition(field()) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		update({ failure: null });
		expect(
			screen.queryByText("Your change wasn't saved. Try again."),
		).toBeNull();
	});
});

describe("offline", () => {
	test("says so in the caller's words, and nothing confirms", async () => {
		const { user, onConfirm } = show();
		goOffline();
		expect(screen.getByText(NOTE)).toBeVisible();
		await user.click(confirm());
		await user.type(field(), "5{Enter}");
		expect(onConfirm).not.toHaveBeenCalled();
	});

	test("keeps what was typed, and confirms again once back online", async () => {
		const { user, onConfirm } = show();
		await user.type(field(), "500");
		goOffline();
		goOnline();
		expect(screen.queryByText(NOTE)).toBeNull();
		expect(field()).toHaveValue("500");
		await user.click(confirm());
		expect(onConfirm).toHaveBeenCalledOnce();
	});

	test("can still be closed", async () => {
		const { user, onClose } = show();
		goOffline();
		await user.click(dismiss());
		expect(onClose).toHaveBeenCalledOnce();
	});
});

describe("closing", () => {
	test("the dismiss button closes without confirming", async () => {
		const { user, onClose, onConfirm } = show();
		await user.click(dismiss());
		expect(onClose).toHaveBeenCalledOnce();
		expect(onConfirm).not.toHaveBeenCalled();
	});

	test("Escape closes", async () => {
		const { user, onClose } = show();
		await user.keyboard("{Escape}");
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});
});

describe("look", () => {
	test("Confirm leads, the dismiss button is quiet, and both wrap a long name", () => {
		show();
		expect(confirm()).toHaveClass("bg-accent", "text-on-accent");
		expect(dismiss()).toHaveClass("bg-page", "border-line-strong");
		for (const button of [confirm(), dismiss()])
			expect(button).toHaveClass(
				"whitespace-normal",
				"wrap-anywhere",
				"max-w-full",
			);
	});

	test("Confirm takes the caller's variant, as for a delete", () => {
		show({ confirmVariant: "danger" });
		expect(confirm()).toHaveClass("text-neg", "border-neg");
	});

	test("is the usual width unless a size is given", () => {
		const { update } = show();
		expect(dialog().parentElement).toHaveClass("max-w-140");
		update({ size: "lg" });
		expect(dialog().parentElement).toHaveClass("max-w-160");
	});
});

test("a submit does not reach a form the dialog was opened from", async () => {
	const outer = vi.fn((event: React.SubmitEvent) => event.preventDefault());
	const onConfirm = vi.fn();
	render(
		<form onSubmit={outer}>
			<WriteDialog
				title="Add money"
				isOpen
				onClose={() => {}}
				isPending={false}
				failure={null}
				dismissLabel="Cancel"
				confirmLabel="Add"
				isReady
				onConfirm={onConfirm}
				offlineNote={NOTE}
			>
				<p>Fields</p>
			</WriteDialog>
		</form>,
	);
	await userEvent.setup().click(confirm());
	expect(onConfirm).toHaveBeenCalledOnce();
	expect(outer).not.toHaveBeenCalled();
});
