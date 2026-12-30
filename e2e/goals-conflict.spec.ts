import type { BrowserContext, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import {
	conflictView,
	dialog,
	goalRow,
	notice,
	panel,
	renameIn,
	secondWindow,
	selectGoal,
	undo,
	userWithGoals,
} from "./goals";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

/** An edit of the target, open here since before another window renamed the Goal. */
async function staleEdit(page: Page, context: BrowserContext) {
	const { vacation } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("e");
	const edit = dialog(page, "Edit Vacation");
	await edit.getByRole("textbox", { name: "Target" }).fill("40000");
	const other = await secondWindow(context);
	await renameIn(other, vacation, "Goa trip");
	await other.close();
	await edit.getByRole("button", { name: "Save changes" }).click();
	await expect(conflictView(page)).toBeVisible();
	return vacation;
}

// BR-F06-29: an edit that meets another window's change.
test("the conflict view sets the two versions side by side, and Keep mine keeps the other's name", async ({
	page,
	context,
}) => {
	await staleEdit(page, context);
	const view = conflictView(page);
	await expect(view.getByRole("row", { name: /^Name/ })).toContainText("Goa trip");
	await expect(view.getByRole("row", { name: /^Target/ })).toContainText(
		"₹40,000.00",
	);
	await expect(view.getByRole("row", { name: /^Target/ })).toContainText(
		"Differs",
	);
	await view.getByRole("button", { name: "Keep mine" }).click();
	await expect(view).toBeHidden();
	await expect(
		panel(page).getByRole("heading", { name: "Goa trip" }),
	).toBeVisible();
	await expect(panel(page)).toContainText("of ₹40,000.00");
});

test("Keep theirs leaves the saved Goal and sends nothing", async ({
	page,
	context,
}) => {
	await staleEdit(page, context);
	const writes: string[] = [];
	page.on("request", (request) => {
		if (request.method() !== "GET") writes.push(request.url());
	});
	await conflictView(page).getByRole("button", { name: "Keep theirs" }).click();
	await expect(conflictView(page)).toBeHidden();
	await expect(
		panel(page).getByRole("heading", { name: "Goa trip" }),
	).toBeVisible();
	await expect(panel(page)).toContainText("of ₹30,000.00");
	expect(writes).toEqual([]);
});

// BR-F06-32: an Undo that meets another window's change.
test("Undo of an edit meets the conflict, and Escape leaves the notice", async ({
	page,
	context,
}) => {
	const { vacation } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("e");
	const edit = dialog(page, "Edit Vacation");
	await edit.getByRole("textbox", { name: "Target" }).fill("40000");
	await edit.getByRole("button", { name: "Save changes" }).click();
	await expect(notice(page, "Vacation saved.")).toBeVisible();
	const other = await secondWindow(context);
	await renameIn(other, vacation, "Goa trip");
	await other.close();
	await undo(page, "Vacation saved.").click();
	await expect(conflictView(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(conflictView(page)).toBeHidden();
	await expect(notice(page, "Vacation saved.")).toBeVisible();
	await undo(page, "Vacation saved.").click();
	await conflictView(page).getByRole("button", { name: "Keep mine" }).click();
	await expect(panel(page)).toContainText("of ₹30,000.00");
});

// Flow 7.3 (F03): a Goal that ended in another window while a Transaction of its was edited.
test("an open edit of a Goal's Transaction becomes read-only once the Goal is archived elsewhere", async ({
	page,
	context,
}) => {
	const { fund } = await userWithGoals(page, {
		path: "/transactions",
	});
	await page.getByRole("row", { name: /To Emergency fund/ }).click();
	await page.keyboard.press("e");
	const edit = dialog(page, "Edit Transaction");
	await expect(edit.getByRole("radio", { name: /^Emergency fund/ })).toBeChecked();
	const other = await secondWindow(context);
	await selectGoal(other, fund);
	await panel(other).getByRole("button", { name: "Archive" }).click();
	const archive = dialog(other, "Archive Emergency fund?");
	await archive.getByRole("button", { name: /^Archive and return/ }).click();
	await expect(goalRow(other, fund)).toHaveAccessibleName(/Archived/);
	await other.close();

	await edit.getByRole("textbox", { name: "Amount" }).fill("9000");
	await edit.getByRole("button", { name: "Save", exact: true }).click();
	await expect(
		edit.getByText(
			"Emergency fund is archived, so its Transactions can't be changed.",
		),
	).toBeVisible();
	await expect(edit.getByRole("textbox", { name: "Amount" })).toBeDisabled();
	// Save had the focus and is gone; Close takes it, so Escape still reaches the dialog.
	await expect(edit.getByRole("button", { name: "Close" }).last()).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(edit).toBeHidden();
});
