import type { Page } from "@playwright/test";

import { scan } from "./axe";
import { expect, test } from "./fixtures";
import {
	chooseRadio,
	conflictView,
	deleteQuestion,
	dialog,
	drawer,
	goalRow,
	limitPopover,
	newGoal,
	notice,
	panel,
	renameIn,
	secondWindow,
	undo,
	userWithGoals,
	userWithNoGoals,
} from "./goals";

const WIDTHS = [
	["phone", { width: 375, height: 740 }],
	["desktop", { width: 1440, height: 1000 }],
] as const;

/** The panel docked, or the drawer below 1180 px. */
const details = (page: Page, phone: boolean) => (phone ? drawer(page) : panel(page));

for (const theme of ["light", "dark"] as const) {
	for (const [size, viewport] of WIDTHS) {
		// AC-F06-12: no serious or critical violation in each view, the panel, the popover and
		// every dialog.
		test.describe(`${theme}, ${size}`, () => {
			test.use({
				viewport,
				colorScheme: theme,
				timezoneId: "Asia/Kolkata",
				locale: "en-IN",
				actionTimeout: 20_000,
			});
			const phone = size === "phone";

			test("the list, the Timeline, the panel and an ended Goal", async ({
				page,
			}) => {
				test.setTimeout(240_000);
				const { vacation, bike } = await userWithGoals(page, {
					reached: true,
				});
				await page.getByRole("button", { name: /^Completed · 1/ }).click();
				await scan(page, "the list");
				if (!phone) {
					await chooseRadio(page, "Timeline");
					await scan(page, "the Timeline");
				}
				await goalRow(page, vacation).click();
				await expect(details(page, phone)).toContainText("Taken out");
				await scan(page, "a Goal's details");
				await details(page, phone)
					.getByRole("button", { name: "View as table" })
					.click();
				await scan(page, "the chart as a table");
				await details(page, phone)
					.getByRole("button", { name: "Close details" })
					.click();
				await goalRow(page, bike).click();
				await expect(details(page, phone)).toContainText("Completed Goal");
				await scan(page, "a completed Goal's details");
			});

			test("the empty page, the locked page and the choice", async ({
				page,
				browser,
			}) => {
				test.setTimeout(240_000);
				await userWithNoGoals(page);
				await scan(page, "the empty page");
				const context = await browser.newContext({
					viewport,
					colorScheme: theme,
					locale: "en-IN",
					timezoneId: "Asia/Kolkata",
				});
				try {
					const other = await context.newPage();
					await userWithGoals(other, { lapsed: true });
					await scan(other, "the page with locked Goals");
					await other
						.getByRole("button", { name: "Choose", exact: true })
						.click();
					await expect(
						dialog(other, "Choose 3 Goals to keep editable"),
					).toBeVisible();
					await scan(other, "the choice of editable Goals");
				} finally {
					await context.close();
				}
			});

			test("the limit popover and every dialog", async ({ page }) => {
				test.setTimeout(300_000);
				const { vacation } = await userWithGoals(page, { full: true });
				await newGoal(page).click();
				await expect(limitPopover(page)).toBeVisible();
				await scan(page, "the limit popover");
				await page.keyboard.press("Escape");
				await expect(limitPopover(page)).toBeHidden();

				await page.getByRole("button", { name: "Share it out" }).click();
				await scan(page, "Share out");
				await page.keyboard.press("Escape");
				await expect(dialog(page, "Share out your savings")).toBeHidden();

				await goalRow(page, vacation).click();
				await expect(details(page, phone)).toContainText("Taken out");
				for (const [key, opened, what] of [
					["a", dialog(page, "Add money to Vacation"), "Add money"],
					["t", dialog(page, "Take money out of Vacation"), "Take out"],
					["e", dialog(page, "Edit Vacation"), "Edit"],
					["Delete", deleteQuestion(page, "Vacation"), "Delete"],
				] as const) {
					await page.keyboard.press(key);
					await expect(opened).toBeVisible();
					if (key === "t") await chooseRadio(opened, /^I spent it/);
					if (key === "e")
						await opened
							.getByRole("button", { name: "Change icon and color" })
							.click();
					await scan(page, what);
					await page.keyboard.press("Escape");
					await expect(opened).toBeHidden();
				}
				await details(page, phone)
					.getByRole("button", { name: "Archive" })
					.click();
				await expect(dialog(page, "Archive Vacation?")).toBeVisible();
				await scan(page, "Archive");
			});

			test("Complete, a notice, the conflict view and the entry dialog's Goals", async ({
				page,
				context,
			}) => {
				test.setTimeout(300_000);
				const { phone: reached, vacation } = await userWithGoals(page, {
					reached: true,
				});
				await goalRow(page, reached)
					.getByRole("button", { name: "Mark as completed" })
					.click();
				await expect(
					dialog(page, "New phone reached its target"),
				).toBeVisible();
				await scan(page, "Complete");
				await page.keyboard.press("Escape");

				await goalRow(page, vacation).click();
				await page.keyboard.press("e");
				const edit = dialog(page, "Edit Vacation");
				await edit.getByRole("textbox", { name: "Target" }).fill("40000");
				await edit.getByRole("button", { name: "Save changes" }).click();
				await expect(notice(page, "Vacation saved.")).toBeVisible();
				await scan(page, "a notice with Undo");
				const other = await secondWindow(context);
				await renameIn(other, vacation, "Goa trip");
				await other.close();
				await undo(page, "Vacation saved.").click();
				await expect(conflictView(page)).toBeVisible();
				await scan(page, "the conflict view");
				await page.keyboard.press("Escape");
				await expect(conflictView(page)).toBeHidden();

				await page.goto("/transactions");
				await page
					.getByRole("button", { name: "Add Transaction" })
					.first()
					.click();
				const entry = dialog(page, "New Transaction");
				await entry.getByRole("textbox", { name: "Amount" }).fill("999999");
				await chooseRadio(entry, "To Goal");
				await expect(
					entry.getByText(/^This is more than your unallocated savings/),
				).toBeVisible();
				await scan(page, "the entry dialog with To Goal");
			});
		});
	}
}
