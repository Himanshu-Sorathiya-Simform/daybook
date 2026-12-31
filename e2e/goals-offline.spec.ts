import { expect, test } from "./fixtures";
import {
	dialog,
	goalRow,
	newGoal,
	notice,
	panel,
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

const OFFLINE = "You are offline. Connect to save.";

// F06 section 10 before M5 (D-241): the list stays, and saving waits.
test("offline, the list stays with as of, and every dialog says it can't save", async ({
	page,
	context,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	await context.setOffline(true);
	try {
		await expect(page.getByText(/^as of /)).toBeVisible();
		await expect(goalRow(page, fund)).toBeVisible();

		await newGoal(page).click();
		const form = dialog(page, "New Goal");
		await expect(form.getByText(OFFLINE)).toBeVisible();
		await expect(
			form.getByRole("button", { name: "Create Goal" }),
		).toHaveAttribute("aria-disabled", "true");
		await page.keyboard.press("Escape");
		await expect(form).toBeHidden();

		await selectGoal(page, vacation);
		for (const [key, name] of [
			["a", "Add money to Vacation"],
			["t", "Take money out of Vacation"],
			["e", "Edit Vacation"],
		] as const) {
			await page.keyboard.press(key);
			await expect(dialog(page, name).getByText(OFFLINE)).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(dialog(page, name)).toBeHidden();
		}
	} finally {
		await context.setOffline(false);
	}
	await expect(page.getByText(/^as of /)).toBeHidden();
});

// BR-F06-31: Undo is tried at once and says why it failed.
test("offline, Undo fails with the notice's message and nothing changes", async ({
	page,
	context,
}) => {
	const { vacation } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("a");
	const add = dialog(page, "Add money to Vacation");
	await add.getByRole("textbox", { name: "Amount" }).fill("1000");
	await add.getByRole("button", { name: "Add ₹1,000.00" }).click();
	const added = "Added ₹1,000.00 to Vacation.";
	await expect(notice(page, added)).toBeVisible();
	await context.setOffline(true);
	try {
		await undo(page, added).click();
		await expect(panel(page).getByRole("alert")).toContainText(
			"The Goal could not be saved. Check your connection and try again.",
		);
	} finally {
		await context.setOffline(false);
	}
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹6,000\.00 of/);
});
