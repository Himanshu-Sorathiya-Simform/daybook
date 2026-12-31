import { expect, test } from "./fixtures";
import {
	chooseRadio,
	dialog,
	drawer,
	goalRow,
	limitPopover,
	newGoal,
	notice,
	scrollsSideways,
	userWithGoals,
} from "./goals";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 375, height: 740 },
	hasTouch: true,
});

// D-512, D-689: the phone layout.
test("the phone shows the List alone, an icon New Goal of 44 px, and never scrolls sideways", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	await expect(goalRow(page, vacation)).toBeVisible();
	await expect(page.getByRole("radio", { name: "Timeline" })).toBeHidden();
	const box = await newGoal(page).boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
	expect(await scrollsSideways(page)).toBe(false);
});

// BR-F06-23: the drawer, with its two buttons in reach.
test("a tapped Goal opens the drawer with Add money and Take money out on screen, and money can be added", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	await goalRow(page, vacation).tap();
	await expect(drawer(page)).toBeVisible();
	for (const name of ["Add money", "Take money out"]) {
		const button = drawer(page).getByRole("button", { name });
		await expect(button).toBeInViewport({ ratio: 1 });
		expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	}
	expect(await scrollsSideways(page)).toBe(false);

	await drawer(page).getByRole("button", { name: "Add money" }).tap();
	const add = dialog(page, "Add money to Vacation");
	await add.getByRole("textbox", { name: "Amount" }).fill("1000");
	const save = add.getByRole("button", { name: "Add ₹1,000.00" });
	expect((await save.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	expect(await scrollsSideways(page)).toBe(false);
	await save.tap();
	await expect(notice(page, "Added ₹1,000.00 to Vacation.")).toBeVisible();
	await drawer(page).getByRole("button", { name: "Close details" }).tap();
	await expect(drawer(page)).toBeHidden();
});

// BR-F06-30: the popover fits a phone.
test("the limit popover and New Goal fit the width", async ({ page }) => {
	await userWithGoals(page, { full: true });
	await newGoal(page).tap();
	await expect(limitPopover(page)).toBeVisible();
	const box = await limitPopover(page).boundingBox();
	expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
	expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
	expect(await scrollsSideways(page)).toBe(false);
});

// BR-F03-48: five types and the Goal tiles in the entry sheet.
test("the entry sheet fits all five types and the Goal tiles", async ({ page }) => {
	await userWithGoals(page, { path: "/transactions" });
	await page.getByRole("button", { name: "Add Transaction" }).first().tap();
	const entry = dialog(page, "New Transaction");
	await chooseRadio(entry, "From Goal");
	await expect(entry.getByRole("radio", { name: /^Vacation/ })).toBeAttached();
	for (const name of ["Expense", "To Goal", "From Goal", /^Vacation/]) {
		const box = await entry
			.getByRole("radio", { name, exact: typeof name === "string" })
			.locator("xpath=ancestor::label[1]")
			.boundingBox();
		expect(box?.x ?? -1, String(name)).toBeGreaterThanOrEqual(0);
		expect((box?.x ?? 0) + (box?.width ?? 0), String(name)).toBeLessThanOrEqual(
			375,
		);
	}
	expect(await scrollsSideways(page)).toBe(false);
});
