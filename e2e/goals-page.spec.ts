import { formatDateYear } from "@/lib/date-format";
import { expect, test } from "./fixtures";
import {
	chooseRadio,
	dialog,
	formats,
	goalRow,
	panel,
	userWithGoals,
	userWithNoGoals,
} from "./goals";
import { query } from "./transactions";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

// BR-F06-22: the summary, the active rows and the ended group.
test("the page shows what is saved, each Goal's progress, and the completed ones on request", async ({
	page,
}) => {
	const { vacation, fund, bike } = await userWithGoals(page);
	await expect(page.getByText("2 of 3 active")).toBeVisible();
	await expect(page.getByText("₹17,000.00").first()).toBeVisible();
	await expect(page.getByText("Unallocated ₹1,83,000.00")).toBeVisible();
	await expect(page.getByText("₹1,15,000.00 to go").first()).toBeVisible();

	const by = formatDateYear(vacation.targetDate!, formats());
	await expect(goalRow(page, vacation)).toHaveAccessibleName(
		new RegExp(
			`^Vacation, ₹5,000\\.00 of ₹30,000\\.00, 16\\.7% · by ${by}, ₹[\\d,.]+ a month to make `,
		),
	);
	await expect(goalRow(page, fund)).toHaveAccessibleName(
		/^Emergency fund, ₹10,000\.00 of ₹1,00,000\.00, 10\.0% · no date/,
	);

	await expect(goalRow(page, bike)).toBeHidden();
	// Closed, the group says how much is still in it.
	const completed = page.getByRole("button", { name: /^Completed · 1/ });
	await expect(completed).toContainText("₹2,000.00 still in it");
	await completed.click();
	await expect(goalRow(page, bike)).toHaveAccessibleName(
		/^Road bike, Reached ₹2,000\.00, Completed .+ · ₹2,000\.00 still in it$/,
	);
});

// BR-F06-23, BR-F06-39: the docked panel, and Up and Down.
test("a selection shows its panel with the chart and its money; Down moves on and Escape clears", async ({
	page,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	await expect(panel(page)).toContainText("Each month");
	await goalRow(page, vacation).click();
	await expect(
		panel(page).getByRole("heading", { name: "Vacation" }),
	).toBeVisible();
	await expect(panel(page)).toContainText("of ₹30,000.00 · 16.7%");
	await expect(
		panel(page).getByRole("region", { name: "Money in and out" }),
	).toContainText("Taken out");
	await expect(panel(page).getByRole("img").first()).toBeVisible();
	await panel(page).getByRole("button", { name: "View as table" }).click();
	await expect(
		panel(page).getByRole("table", { name: "Progress by month" }),
	).toBeVisible();

	// The other row, whichever way round the two stand.
	await goalRow(page, vacation).click();
	await expect(panel(page)).toContainText("Each month");
	const ids = await page
		.getByRole("grid", { name: "Active" })
		.locator("[data-key]")
		.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-key")));
	const [first, second] =
		ids[0] === vacation.id ? [vacation, fund] : [fund, vacation];
	await goalRow(page, first).click();
	await page.keyboard.press("ArrowDown");
	await expect(goalRow(page, second)).toHaveAttribute("aria-selected", "true");
	await expect(
		panel(page).getByRole("heading", { name: second.name }),
	).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(goalRow(page, second)).toHaveAttribute("aria-selected", "false");
});

// BR-F06-23, BR-F03-78: from the panel to the Goal's Transactions, and from one back to it.
test("See 2 Transactions opens them filtered to the Goal", async ({ page }) => {
	const { vacation } = await userWithGoals(page);
	await goalRow(page, vacation).click();
	await panel(page).getByRole("link", { name: "See 2 Transactions" }).click();
	await expect(page).toHaveURL(
		new RegExp(`/transactions\\?.*goal=${vacation.id}`),
	);
	const rows = page
		.getByRole("grid", { name: "Transactions" })
		.locator('[role="row"][data-key]');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toHaveAccessibleName(/From Vacation/);
	await expect(rows.nth(1)).toHaveAccessibleName(/To Vacation/);
});

// BR-F06-36: a link opens the page on that Goal, also one that ended.
test("?open=<id> selects the Goal, opens its group and leaves the address", async ({
	page,
}) => {
	const { fund, bike } = await userWithGoals(page);
	await page.goto(`/goals?open=${fund.id}`);
	await expect(goalRow(page, fund)).toHaveAttribute("aria-selected", "true");
	await expect.poll(() => query(page)).toBe("");
	await page.goto(`/goals?open=${bike.id}`);
	await expect(goalRow(page, bike)).toHaveAttribute("aria-selected", "true");
	await expect(panel(page)).toContainText("Completed Goal");
	await page.goto("/goals?open=not-an-id");
	await expect(goalRow(page, fund)).toHaveAttribute("aria-selected", "false");
});

// BR-F06-37, D-689: the Timeline, remembered on the device.
test("the Timeline shows each Goal, keeps the selection, and is drawn first after a reload", async ({
	page,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	await goalRow(page, vacation).click();
	await chooseRadio(page, "Timeline");
	await expect(page.getByText("Dots: at your pace")).toBeVisible();
	await expect(goalRow(page, vacation)).toHaveAttribute("aria-selected", "true");
	await goalRow(page, fund).click();
	await expect(
		panel(page).getByRole("heading", { name: "Emergency fund" }),
	).toBeVisible();

	await page.reload({ waitUntil: "commit" });
	await expect(page.getByText("Dots: at your pace")).toBeVisible();
	await expect(page.getByRole("radio", { name: "Timeline" })).toBeChecked();
});

// BR-F06-45: with no Goal, the ideas.
test("with no Goal the page offers ideas, and one fills the form in", async ({
	page,
}) => {
	await userWithNoGoals(page);
	await expect(page.getByText("No Goals yet.")).toBeVisible();
	await expect(panel(page)).toHaveCount(0);
	await page.getByRole("button", { name: /^Car/ }).click();
	const form = dialog(page, "New Goal");
	await expect(
		form.getByRole("textbox", { name: "What are you saving for?" }),
	).toHaveValue("Car");
	await expect(
		form.getByRole("radio", { name: "By a monthly amount" }),
	).toBeChecked();
});
