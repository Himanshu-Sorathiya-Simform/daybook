import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { OnboardingPanel } from "../OnboardingPanel";
import { entryApi, WithEntryDialog } from "./helpers";

function renderPanel() {
	const api = entryApi();
	const view = render(
		<WithEntryDialog api={api}>
			<OnboardingPanel />
		</WithEntryDialog>,
	);
	return { ...view, api, user: userEvent.setup() };
}

describe("OnboardingPanel (BR-F08-19, AC-F08-06)", () => {
	test("says what the spec says, and nothing more", () => {
		renderPanel();
		expect(screen.getByText("Welcome to Daybook")).toBeVisible();
		expect(
			screen.getByText(
				"Add your first Transaction to see your month take shape.",
			),
		).toBeVisible();
	});

	test("has one action, Add Transaction, and no Load demo data until F15 (D-640)", () => {
		renderPanel();
		expect(screen.getAllByRole("button")).toHaveLength(1);
		expect(
			screen.getByRole("button", { name: "Add Transaction" }),
		).toBeVisible();
		expect(screen.queryByText(/demo/i)).toBeNull();
	});

	test("Add Transaction opens the app's entry dialog as a new Transaction", async () => {
		const { api, user } = renderPanel();
		await user.click(screen.getByRole("button", { name: "Add Transaction" }));
		expect(api.openNew).toHaveBeenCalledTimes(1);
		expect(api.openNew).toHaveBeenCalledWith();
		expect(api.openEdit).not.toHaveBeenCalled();
		expect(api.openDuplicate).not.toHaveBeenCalled();
	});

	test("the keyboard opens it too", async () => {
		const { api, user } = renderPanel();
		await user.tab();
		expect(
			screen.getByRole("button", { name: "Add Transaction" }),
		).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(api.openNew).toHaveBeenCalledTimes(1);
	});

	test("sits in one section of its own", () => {
		const { container } = renderPanel();
		expect(container.querySelectorAll("section")).toHaveLength(1);
	});

	test("needs the entry dialog above it, which the logged-in layout provides", () => {
		const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() => render(<OnboardingPanel />)).toThrow(
			"useEntryDialog needs the EntryDialogHost above it.",
		);
		quiet.mockRestore();
	});
});
