import { expect, test } from "./fixtures";
import {
	deleteQuestion,
	dialog,
	goalRow,
	limitPopover,
	newGoal,
	notice,
	panel,
	userWithGoals,
} from "./goals";
import { tabTo } from "./keyboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

// AC-F06-12, BR-F06-39: the page by keyboard alone.
test("a Goal is reached, selected and funded by keyboard, and Undo is reached by Tab", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	await tabTo(page, newGoal(page), 40);
	const first = page
		.getByRole("grid", { name: "Active" })
		.getByRole("row")
		.first();
	await tabTo(page, first, 10);
	await page.keyboard.press("Space");
	await expect(first).toHaveAttribute("aria-selected", "true");
	if ((await goalRow(page, vacation).getAttribute("aria-selected")) !== "true")
		await page.keyboard.press("ArrowDown");
	await expect(goalRow(page, vacation)).toHaveAttribute("aria-selected", "true");

	await page.keyboard.press("a");
	const add = dialog(page, "Add money to Vacation");
	const amount = add.getByRole("textbox", { name: "Amount" });
	await expect(amount).toBeFocused();
	await amount.press("ControlOrMeta+a");
	await page.keyboard.type("1000");
	await tabTo(page, add.getByRole("button", { name: "Add ₹1,000.00" }), 10);
	await page.keyboard.press("Enter");
	const added = notice(page, "Added ₹1,000.00 to Vacation.");
	await expect(added).toBeVisible();
	await tabTo(page, added.getByRole("button", { name: "Undo" }), 40);
	await page.keyboard.press("Enter");
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹5,000\.00 of/);
});

test("A, T, E and Delete open their dialogs, Escape closes each, and the Goal stays selected", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	await goalRow(page, vacation).click();
	for (const [key, opened] of [
		["a", dialog(page, "Add money to Vacation")],
		["t", dialog(page, "Take money out of Vacation")],
		["e", dialog(page, "Edit Vacation")],
		["Delete", deleteQuestion(page, "Vacation")],
	] as const) {
		await page.keyboard.press(key);
		await expect(opened).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(opened).toBeHidden();
		await expect(goalRow(page, vacation)).toHaveAttribute(
			"aria-selected",
			"true",
		);
	}
	await page.keyboard.press("Escape");
	await expect(goalRow(page, vacation)).toHaveAttribute("aria-selected", "false");
});

test("no key acts with nothing selected, and a completed Goal takes no A or E", async ({
	page,
}) => {
	const { bike } = await userWithGoals(page);
	for (const key of ["a", "t", "e", "Delete"]) await page.keyboard.press(key);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(page.getByRole("alertdialog")).toHaveCount(0);

	await page.goto(`/goals?open=${bike.id}`);
	await expect(panel(page)).toContainText("Completed Goal");
	await page.keyboard.press("a");
	await page.keyboard.press("e");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await page.keyboard.press("t");
	await expect(dialog(page, "Take money out of Road bike")).toBeVisible();
});

// BR-F06-30: the popover takes the focus and gives it back.
test("the limit popover opens from the keyboard, holds the focus, and Escape returns it", async ({
	page,
}) => {
	await userWithGoals(page, { full: true });
	await newGoal(page).focus();
	await page.keyboard.press("Enter");
	await expect(limitPopover(page)).toBeVisible();
	await tabTo(
		page,
		limitPopover(page).getByRole("button", { name: "Archive Vacation" }),
		5,
	);
	await page.keyboard.press("Escape");
	await expect(limitPopover(page)).toBeHidden();
	await expect(newGoal(page)).toBeFocused();
});
