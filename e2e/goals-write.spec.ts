import { expect, test } from "./fixtures";
import {
	chooseRadio,
	deleteQuestion,
	dialog,
	fillGoal,
	goalRow,
	limitPopover,
	namedRow,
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

const UNALLOCATED = "Unallocated ₹1,83,000.00";

// AC-F06-11, root TST-4: funding a Goal, and the Free limit.
test("a fourth New Goal opens the limit popover; archiving from it makes room, and the Goal is created and funded", async ({
	page,
}) => {
	const { laptop } = await userWithGoals(page, { full: true });
	await expect(page.getByText("3 of 3 active")).toBeVisible();
	await newGoal(page).click();
	await expect(limitPopover(page)).toBeVisible();
	await expect(dialog(page, "New Goal")).toHaveCount(0);
	// Nothing was ever added to it, so it is offered first.
	await expect(limitPopover(page).getByRole("listitem").first()).toContainText(
		"New laptop Nothing added yet",
	);
	await limitPopover(page)
		.getByRole("button", { name: "Archive New laptop" })
		.click();
	await dialog(page, "Archive New laptop?")
		.getByRole("button", { name: "Archive New laptop" })
		.click();
	await expect(notice(page, "New laptop archived.")).toBeVisible();
	await expect(page.getByText("2 of 3 active")).toBeVisible();
	await expect(goalRow(page, laptop)).toBeVisible();

	await newGoal(page).click();
	const form = dialog(page, "New Goal");
	await fillGoal(form, { name: "Car", target: "50000" });
	await form.getByRole("button", { name: "Create Goal" }).click();
	await expect(notice(page, "Car created.")).toBeVisible();
	await expect(page.getByText("3 of 3 active")).toBeVisible();

	await panel(page).getByRole("button", { name: "Add money" }).click();
	const add = dialog(page, "Add money to Car");
	await add.getByRole("textbox", { name: "Amount" }).fill("2500");
	await add.getByRole("button", { name: "Add ₹2,500.00" }).click();
	await expect(notice(page, "Added ₹2,500.00 to Car.")).toBeVisible();
	await expect(namedRow(page, "Car")).toHaveAccessibleName(
		/^Car, ₹2,500\.00 of ₹50,000\.00, 5\.0%/,
	);
});

// BR-F06-41, BR-F06-32: a Goal with an opening amount, and its Undo.
test("New Goal with money already saved adds it, and Undo removes both", async ({
	page,
}) => {
	await userWithGoals(page);
	await newGoal(page).click();
	const form = dialog(page, "New Goal");
	await fillGoal(form, { name: "Car", target: "50000" });
	await form.getByRole("textbox", { name: /^Already saved some\?/ }).fill("3000");
	await form.getByRole("button", { name: "Create Goal" }).click();
	const text = "Car created. ₹3,000.00 added from your unallocated savings.";
	await expect(notice(page, text)).toBeVisible();
	await expect(page.getByText("Unallocated ₹1,80,000.00")).toBeVisible();
	await undo(page, text).click();
	await expect(namedRow(page, "Car")).toHaveCount(0);
	await expect(page.getByText(UNALLOCATED)).toBeVisible();
});

// BR-F06-27, BR-F06-31: Edit and its Undo.
test("Edit changes the target, and Undo puts it back", async ({ page }) => {
	const { vacation } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("e");
	const edit = dialog(page, "Edit Vacation");
	await edit.getByRole("textbox", { name: "Target" }).fill("40000");
	await edit.getByRole("button", { name: "Save changes" }).click();
	await expect(notice(page, "Vacation saved.")).toBeVisible();
	await expect(panel(page)).toContainText("of ₹40,000.00 · 12.5%");
	await undo(page, "Vacation saved.").click();
	await expect(panel(page)).toContainText("of ₹30,000.00 · 16.7%");
	await expect(notice(page, "Vacation saved.")).toHaveCount(0);
});

// BR-F06-24, BR-F06-25: money in and out, with where it goes.
test("Add money and Take money out move the figures, and Undo of each puts them back", async ({
	page,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("a");
	const add = dialog(page, "Add money to Vacation");
	await add.getByRole("textbox", { name: "Amount" }).fill("25000");
	await add.getByRole("button", { name: "Add ₹25,000.00" }).click();
	const added = "Added ₹25,000.00 to Vacation. It has reached its target.";
	await expect(notice(page, added)).toBeVisible();
	await expect(panel(page)).toContainText("100.0%");
	await undo(page, added).click();
	await expect(panel(page)).toContainText("16.7%");

	await page.keyboard.press("t");
	const take = dialog(page, "Take money out of Vacation");
	await take.getByRole("textbox", { name: "Amount" }).fill("5000.01");
	await expect(
		take.getByText("You can take out at most ₹5,000.00 from Vacation."),
	).toBeVisible();
	await take.getByRole("textbox", { name: "Amount" }).fill("2000");
	// With one other Goal, the choice names it.
	await chooseRadio(take, "To Emergency fund");
	await take.getByRole("button", { name: "Move ₹2,000.00" }).click();
	const moved =
		"Took ₹2,000.00 out of Vacation. ₹2,000.00 moved to Emergency fund.";
	await expect(notice(page, moved)).toBeVisible();
	await expect(goalRow(page, fund)).toHaveAccessibleName(/₹12,000\.00 of/);
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹3,000\.00 of/);
	await undo(page, moved).click();
	await expect(goalRow(page, fund)).toHaveAccessibleName(/₹10,000\.00 of/);
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹5,000\.00 of/);
	await expect(page.getByText(UNALLOCATED)).toBeVisible();
});

// BR-F06-26: Share it out.
test("Share it out adds to several Goals at once, and Undo takes all of it back", async ({
	page,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	await page.getByRole("button", { name: "Share it out" }).click();
	const share = dialog(page, "Share out your savings");
	await share.getByRole("textbox", { name: "Amount for Vacation" }).fill("1000");
	await share
		.getByRole("textbox", { name: "Amount for Emergency fund" })
		.fill("4000");
	await share.getByRole("button", { name: "Add ₹5,000.00 to 2 Goals" }).click();
	await expect(notice(page, "Added ₹5,000.00 to 2 Goals.")).toBeVisible();
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹6,000\.00 of/);
	await expect(goalRow(page, fund)).toHaveAccessibleName(/₹14,000\.00 of/);
	await undo(page, "Added ₹5,000.00 to 2 Goals.").click();
	await expect(page.getByText(UNALLOCATED)).toBeVisible();
});

// BR-F06-28, BR-F06-10: Complete, Archive and Reopen.
test("a reached Goal is completed from its row; Archive returns the money; Reopen brings a Goal back", async ({
	page,
}) => {
	const { phone, vacation, bike } = await userWithGoals(page, { reached: true });
	await goalRow(page, phone)
		.getByRole("button", { name: "Mark as completed" })
		.click();
	await dialog(page, "New phone reached its target")
		.getByRole("button", { name: "Mark as completed" })
		.click();
	await expect(notice(page, "New phone completed.")).toBeVisible();
	await expect(page.getByText("2 of 3 active")).toBeVisible();

	await selectGoal(page, vacation);
	await panel(page).getByRole("button", { name: "Archive" }).click();
	await dialog(page, "Archive Vacation?")
		.getByRole("button", { name: "Archive and return ₹5,000.00" })
		.click();
	const archived =
		"Vacation archived. ₹5,000.00 is back in your unallocated savings.";
	await expect(notice(page, archived)).toBeVisible();
	await expect(page.getByText("1 of 3 active")).toBeVisible();
	await undo(page, archived).click();
	await expect(page.getByText("2 of 3 active")).toBeVisible();
	await expect(goalRow(page, vacation)).toHaveAccessibleName(/₹5,000\.00 of/);

	await selectGoal(page, bike);
	await panel(page).getByRole("button", { name: "Reopen" }).click();
	await expect(notice(page, "Road bike reopened.")).toBeVisible();
	await expect(page.getByText("3 of 3 active")).toBeVisible();
});

// BR-F06-19, BR-F06-20: Delete takes the Goal's Transactions, and has no Undo.
test("Delete names the Transactions that go with the Goal, and they are gone from Transactions", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	await selectGoal(page, vacation);
	await page.keyboard.press("Delete");
	await expect(deleteQuestion(page, "Vacation")).toContainText(
		"Its 2 Transactions are deleted too",
	);
	await deleteQuestion(page, "Vacation")
		.getByRole("button", { name: "Delete Goal and 2 Transactions" })
		.click();
	const text = "Vacation deleted with its 2 Transactions.";
	await expect(notice(page, text)).toBeVisible();
	await expect(undo(page, text)).toHaveCount(0);
	await expect(goalRow(page, vacation)).toHaveCount(0);
	await page.goto("/transactions");
	await expect(page.getByRole("row", { name: /Emergency fund/ })).toBeVisible();
	await expect(page.getByRole("row", { name: /Vacation/ })).toHaveCount(0);
});

// BR-F06-13, BR-F06-15, BR-F06-40: after Premium ends.
test("with 5 active Goals on Free two are locked, and the choice of 3 decides which", async ({
	page,
}) => {
	const { vacation, laptop } = await userWithGoals(page, { lapsed: true });
	await expect(
		page.getByText(
			"Premium ended, so 2 Goals are locked. Choose which 3 stay editable.",
		),
	).toBeVisible();
	await page.getByRole("button", { name: "Choose", exact: true }).click();
	const choice = dialog(page, "Choose 3 Goals to keep editable");
	const save = choice.getByRole("button", { name: "Save choice" });
	const picks = choice.getByRole("checkbox");
	await expect(picks).toHaveCount(5);
	for (const box of await picks.all())
		if (await box.isChecked())
			await box.locator("xpath=ancestor::label[1]").click();
	await expect(choice.getByText("0 of 3 chosen")).toBeVisible();
	await expect(save).toHaveAttribute("aria-disabled", "true");
	for (const name of [/^Emergency fund/, /^New laptop/, /^Camera/])
		await choice
			.getByRole("checkbox", { name })
			.locator("xpath=ancestor::label[1]")
			.click();
	await save.click();
	await expect(choice).toBeHidden();
	await expect(page.getByText("2 Goals are locked.")).toBeVisible();
	await selectGoal(page, vacation);
	await expect(panel(page)).toContainText("Locked");
	await expect(panel(page).getByRole("button", { name: "Add money" })).toHaveCount(
		0,
	);
	await selectGoal(page, laptop);
	await expect(
		panel(page).getByRole("button", { name: "Add money" }),
	).toBeVisible();
});

// BR-F03-48, BR-F03-51: a Goal's money from the entry dialog, which every page has.
test("N adds To Goal from the Goals page, and the page's figures follow", async ({
	page,
}) => {
	const { fund } = await userWithGoals(page);
	await page.keyboard.press("n");
	const entry = dialog(page, "New Transaction");
	await entry.getByRole("textbox", { name: "Amount" }).fill("1500");
	await chooseRadio(entry, "To Goal");
	await chooseRadio(entry, /^Emergency fund · 10\.0%/);
	await entry.getByRole("button", { name: "Save", exact: true }).click();
	await expect(entry).toBeHidden();
	await expect(goalRow(page, fund)).toHaveAccessibleName(/₹11,500\.00 of/);
	await expect(page.getByText("Unallocated ₹1,81,500.00")).toBeVisible();
});
