import { scan } from "./axe";
import { open, userWithGolden, userWithProfile } from "./data";
import { expect, test } from "./fixtures";
import {
	box,
	button,
	customize,
	day,
	dayPopover,
	done,
	editingBar,
	hideWidget,
	makeView,
	monthControl,
	newView,
	OCTOBER,
	startMyView,
	widget,
} from "./dashboard";

const WIDTHS = [
	["phone", { width: 375, height: 740 }],
	["desktop", { width: 1440, height: 1000 }],
] as const;

for (const theme of ["light", "dark"] as const) {
	for (const [size, viewport] of WIDTHS) {
		test.describe(`${theme}, ${size}`, () => {
			test.use({
				viewport,
				colorScheme: theme,
				timezoneId: "Asia/Kolkata",
				locale: "en-IN",
			});

			// AC-F08-10: the page, the charts as tables, the popover, the month menu and Pace.
			test("the page, its popover, the month menu, Pace and the tables have no serious violation", async ({
				page,
			}) => {
				test.setTimeout(240_000);
				await userWithGolden(page, OCTOBER);
				await expect(page.getByText("Spent in October 2026")).toBeVisible();
				await scan(page, "the October dashboard");

				await day(page, "12 Oct: ₹1,499.00").click();
				await expect(dayPopover(page, "Mon, 12 Oct")).toBeVisible();
				await scan(page, "the day popover");
				await page.keyboard.press("Escape");
				await expect(dayPopover(page, "Mon, 12 Oct")).toBeHidden();

				await page
					.getByRole("radio", { name: "Pace" })
					.locator("xpath=ancestor::label[1]")
					.click();
				await expect(
					page.getByText(/^By day 31 you had spent/),
				).toBeVisible();
				await scan(page, "the Pace view");

				await monthControl(page).click();
				await expect(
					page.getByRole("option", { name: "October 2026, ₹31,168" }),
				).toBeVisible();
				await scan(page, "the month menu");
				await page.keyboard.press("Escape");

				await widget(page, "Spending by category")
					.getByRole("button", { name: "View as table" })
					.click();
				await expect(
					page.getByRole("table", {
						name: "Spending by category, October 2026",
					}),
				).toBeVisible();
				await scan(page, "Spending by category as a table");
				await widget(page, "Income vs expenses")
					.getByRole("button", { name: "View as table" })
					.click();
				await expect(
					page.getByRole("table", {
						name: "Income and spending, the last 12 months",
					}),
				).toBeVisible();
				await scan(page, "Income vs expenses as a table");
			});

			// AC-F08-10: Customize mode and its dialogs.
			test("Customize mode, Rename, Delete, Reset and the limit reason have no serious violation", async ({
				page,
			}) => {
				test.setTimeout(240_000);
				await userWithGolden(page, OCTOBER);
				await expect(page.getByText("Spent in October 2026")).toBeVisible();
				await startMyView(page);
				await scan(page, "Customize mode on a new view");

				await hideWidget(page, "Goals");
				await expect(box(page, "goals")).toHaveCount(0);
				await expect(button(page, "+ Goals")).toBeVisible();
				await scan(page, "Customize mode with a hidden widget's chip");

				await button(page, "Rename").click();
				await expect(
					page.getByRole("dialog", { name: "Rename view" }),
				).toBeVisible();
				await scan(page, "the Rename dialog");
				await page
					.getByRole("dialog", { name: "Rename view" })
					.getByRole("textbox", { name: "Name" })
					.fill("");
				await page
					.getByRole("dialog", { name: "Rename view" })
					.getByRole("button", { name: "Save" })
					.click();
				await expect(
					page.getByText("Enter a name for this view."),
				).toBeVisible();
				await scan(page, "the Rename dialog with its error");
				await page.keyboard.press("Escape");

				await button(page, "Delete").click();
				await expect(
					page.getByRole("alertdialog", { name: "Delete “My view”?" }),
				).toBeVisible();
				await scan(page, "the Delete confirmation");
				await page.keyboard.press("Escape");

				await button(page, "Reset to default").click();
				await expect(
					page.getByRole("alertdialog", {
						name: "Reset your dashboard to the default layout?",
					}),
				).toBeVisible();
				await scan(page, "the Reset confirmation");
				await page.keyboard.press("Escape");

				await done(page).click();
				await expect(editingBar(page)).toHaveCount(0);
				await scan(page, "the dashboard after Done");
				await expect(customize(page)).toBeVisible();
			});

			test("five views, offline and a failed month have no serious violation", async ({
				page,
				context,
			}) => {
				test.setTimeout(240_000);
				await userWithGolden(page, OCTOBER);
				for (let count = 1; count <= 5; count++) {
					await newView(page).click();
					await done(page).click();
				}
				await expect(
					page.getByText("You can save up to 5 views of your own."),
				).toBeVisible();
				await scan(page, "the limit reason under five pills");

				await context.setOffline(true);
				try {
					await expect(
						page.getByText("You are offline. Connect to save.").first(),
					).toBeVisible();
					await scan(page, "the offline reason under the pills");
					await customize(page).click({ force: true });
					await page
						.getByRole("button", { name: "Previous month" })
						.click();
					await expect(
						page.getByText("You're offline.").first(),
					).toBeVisible();
					await scan(page, "a month that is not saved on this device");
				} finally {
					await context.setOffline(false);
				}

				// Back on October (September, the first month, has no Previous), a failing November.
				await open(page, OCTOBER);
				await page.route("**/api/dashboard?month=2026-11", (route) =>
					route.fulfill({
						status: 500,
						body: "{}",
						contentType: "application/json",
					}),
				);
				await page.getByRole("button", { name: "Next month" }).click();
				await expect(
					page.getByText("This could not be loaded.").first(),
				).toBeVisible({ timeout: 40_000 });
				await scan(page, "the failed state with Retry");
			});

			test("the welcome panel of an empty account has no serious violation", async ({
				page,
			}) => {
				test.setTimeout(120_000);
				await userWithProfile(page, "/dashboard");
				await expect(page.getByText("Welcome to Daybook")).toBeVisible();
				await scan(page, "the welcome panel");
			});

			test("a month with no Transactions and one with a month before the first have no serious violation", async ({
				page,
			}) => {
				test.setTimeout(120_000);
				await userWithGolden(page, "/dashboard?month=2026-08");
				await expect(page.getByText("Spent in August 2026")).toBeVisible();
				await scan(page, "a month before golden's first Transaction");
				await makeView(page);
				await scan(page, "that month with a view of one's own");
			});
		});
	}
}
