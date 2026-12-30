import { clientAddress, expect, test } from "./fixtures";
import { goalRow, panel, userWithGoals } from "./goals";
import { requestsTo } from "./transactions";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

// STATE-5, BR-F06-22: the first HTML already holds the Goals.
test("the server's first HTML holds the Goals and the summary", async ({
	page,
	browser,
}) => {
	const { vacation, fund } = await userWithGoals(page);
	const context = await browser.newContext({
		storageState: await page.context().storageState(),
		javaScriptEnabled: false,
		extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
		timezoneId: "Asia/Kolkata",
		locale: "en-IN",
	});
	try {
		const bare = await context.newPage();
		await bare.goto("/goals");
		await expect(goalRow(bare, vacation)).toBeVisible();
		await expect(goalRow(bare, fund)).toBeVisible();
		await expect(bare.getByText("Unallocated ₹1,83,000.00")).toBeVisible();
	} finally {
		await context.close();
	}
});

// STATE-5: the browser asks for none of what the server sent.
test("loading the page asks for the Goals by no request", async ({ page }) => {
	const { vacation } = await userWithGoals(page, { path: "/transactions" });
	const reads = requestsTo(page, /^\/api\/goals$/);
	await page.goto("/goals");
	await expect(goalRow(page, vacation)).toBeVisible();
	await page.waitForLoadState("networkidle");
	expect(reads).toEqual([]);
});

// BR-F06-23, BR-F06-38: a selection reads that Goal's Transactions alone.
test("selecting a Goal reads its Transactions, with the Goal as the filter", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	const reads = requestsTo(page, /^\/api\/transactions$/);
	await goalRow(page, vacation).click();
	await expect(
		panel(page).getByRole("link", { name: "See 2 Transactions" }),
	).toBeVisible();
	await expect(panel(page).getByText("Taken out")).toBeVisible();
	expect(reads.length).toBeGreaterThan(0);
	for (const read of reads) expect(read).toContain(`goal=${vacation.id}`);
});
