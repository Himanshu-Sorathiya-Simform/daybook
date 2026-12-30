import { onboardedUser } from "./accounts";
import { expect, test } from "./fixtures";

test.use({ viewport: { width: 1440, height: 1000 } });

// D-675: G then a letter opens a page.
test("G then a letter moves between pages", async ({ page }) => {
	await onboardedUser(page);
	// The attribute is written in the browser, so it shows the keys are being heard.
	await expect(
		page.getByRole("button", { name: "Add Transaction" }).first(),
	).toHaveAttribute("aria-keyshortcuts", "N");
	for (const [key, path] of [
		["b", "/budgets"],
		["s", "/subscriptions"],
		["g", "/goals"],
		["t", "/transactions"],
	] as const) {
		await page.keyboard.press("g");
		await page.keyboard.press(key);
		await expect(page).toHaveURL(path);
	}
});

// NFR-13, D-671, D-674: the list, its own dialog resting the page's keys, and the labels.
test("? opens the list, which rests the page's keys, and the Add button names N", async ({
	page,
}) => {
	await onboardedUser(page);
	const add = page.getByRole("button", { name: "Add Transaction" }).first();
	await expect(add).toHaveAttribute("aria-keyshortcuts", "N");

	await page.keyboard.press("Shift+?");
	const list = page.getByRole("dialog", { name: "Keyboard shortcuts" });
	await expect(list).toBeVisible();
	await expect(list.getByText("Add a Transaction")).toBeVisible();

	await page.keyboard.press("n");
	await expect(page.getByRole("dialog", { name: "New Transaction" })).toHaveCount(
		0,
	);
	await page.keyboard.press("Escape");
	await expect(list).toBeHidden();
	await page.keyboard.press("n");
	await expect(
		page.getByRole("dialog", { name: "New Transaction" }),
	).toBeVisible();
});

// D-672: the switch is kept for the device.
test("single keys turned off stay off after a reload, and the menu still opens the list", async ({
	page,
}) => {
	await onboardedUser(page);
	await page.keyboard.press("Shift+?");
	await page.getByText("Single-key shortcuts").click();
	await page.keyboard.press("Escape");
	await page.reload();

	const add = page.getByRole("button", { name: "Add Transaction" }).first();
	await expect(add).toBeVisible();
	await expect(add).not.toHaveAttribute("aria-keyshortcuts");
	await page.keyboard.press("n");
	await expect(page.getByRole("dialog")).toHaveCount(0);

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click();
	await expect(page.getByRole("switch")).not.toBeChecked();
});
