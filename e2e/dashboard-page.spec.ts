import { open, userWithGolden, userWithProfile } from "./data";
import { expect, test } from "./fixtures";
import { currentMonth, monthName } from "./budgets";
import {
	box,
	day,
	dayPopover,
	monthControl,
	OCTOBER,
	strip,
	widget,
} from "./dashboard";
import { expectHeader } from "./transactions";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 1440, height: 1000 },
});

// Golden's October: the figures of F08 section 5, which hold on any real day because the
// page is asked for the month in the URL.

// AC-F08-06, BR-F08-19, D-640: an empty account's panel, and what the first Transaction does.
test("a new user sees the welcome panel, and the first Transaction replaces it with the summary and widgets", async ({
	page,
}) => {
	await userWithProfile(page, "/dashboard");
	await expect(
		page.getByRole("heading", { level: 1, name: "Dashboard" }),
	).toBeVisible();
	await expect(page.getByText("Welcome to Daybook")).toBeVisible();
	await expect(
		page.getByText("Add your first Transaction to see your month take shape."),
	).toBeVisible();
	// No demo button until F15 (D-640); no summary, no finance widgets, only Investments.
	await expect(page.getByText(/demo/i)).toHaveCount(0);
	await expect(page.getByText(/^Spent in /)).toHaveCount(0);
	for (const id of [
		"recent",
		"budgets",
		"categories",
		"incomeExpenses",
		"goals",
	]) {
		await expect(box(page, id)).toHaveCount(0);
	}
	await expect(box(page, "investments")).toHaveCount(1);

	await page
		.getByRole("main")
		.getByRole("button", { name: "Add Transaction" })
		.click();
	const entry = page.getByRole("dialog", { name: "New Transaction" });
	await entry.getByRole("textbox", { name: "Amount" }).fill("250");
	const payee = entry.getByRole("combobox", { name: "Payee" });
	await payee.fill("Chai Point");
	await payee.press("Escape");
	await entry
		.getByRole("radio", { name: "Food" })
		.locator("xpath=ancestor::label[1]")
		.click();
	await entry.getByRole("button", { name: "Save", exact: true }).click();
	await expect(entry).toBeHidden();

	await expect(page.getByText("Welcome to Daybook")).toHaveCount(0);
	await expect(page.getByText(/^Spent in /)).toBeVisible();
	await expect(
		page.getByRole("link", { name: "₹250.00, open these Transactions" }).first(),
	).toBeVisible();
	for (const id of [
		"recent",
		"budgets",
		"categories",
		"incomeExpenses",
		"goals",
	]) {
		await expect(box(page, id)).toHaveCount(1);
	}
	await expect(
		widget(page, "Recent Transactions").getByRole("link", {
			name: /^Chai Point, Food/,
		}),
	).toBeVisible();
});

// AC-F08-26, AC-F08-02: golden October's summary, its links, and the list's header agreeing.
test("October's summary shows golden's figures and each figure opens its Transactions", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	const spent = page.getByRole("link", {
		name: "₹31,168.00, open these Transactions",
	});
	await expect(spent).toHaveAttribute(
		"href",
		"/transactions?from=2026-10-01&to=2026-10-31&type=expense,refund",
	);
	await expect(
		page.getByText("₹3,119.00 more than September (+11.1%)"),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "₹85,000.00, open these Transactions" }),
	).toHaveAttribute(
		"href",
		"/transactions?from=2026-10-01&to=2026-10-31&type=income",
	);
	for (const text of [
		"₹12,000.00 less than September",
		"₹53,832.00",
		"₹15,119.00 less than September",
		"63.3%",
		"7.8 points lower",
		"₹53,832.00",
		"2 over, 1 at limit, 1 near limit",
	]) {
		await expect(page.getByText(text).first()).toBeVisible();
	}
	await expect(
		page.getByRole("link", {
			name: /^To Goals ₹7,000\.00, open these Transactions/,
		}),
	).toHaveAttribute(
		"href",
		"/transactions?from=2026-10-01&to=2026-10-31&type=goal_contribution,goal_withdrawal",
	);

	// The same figure on the list's header (TST-2).
	await spent.click();
	await expect(page).toHaveURL(/\/transactions\?from=2026-10-01&to=2026-10-31/);
	await expectHeader(page, { count: 10, inText: "₹0.00", out: "₹31,168.00" });
});

// AC-F08-07, BR-F08-09, BR-F08-11: a food bar opens the month's food Transactions.
test("the Budgets widget's Food bar and the category bar open October's food Transactions with Out 6,220.00", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const food = widget(page, "Budgets").getByRole("link", {
		name: /^Food, Over by ₹1,220\.00/,
	});
	await expect(food).toHaveAttribute(
		"href",
		"/transactions?from=2026-10-01&to=2026-10-31&cat=food",
	);
	await food.click();
	await expect(page).toHaveURL(/cat=food/);
	await expectHeader(page, { count: 4, inText: "₹0.00", out: "₹6,220.00" });

	await page.goBack();
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await widget(page, "Spending by category")
		.getByRole("link", { name: /^Food ₹6,220\.00 20\.0%/ })
		.click();
	await expectHeader(page, { count: 4, inText: "₹0.00", out: "₹6,220.00" });
});

// AC-F08-16, AC-F08-27, BR-F08-31: the day popover and the Pace sentence.
test("12 October opens the popover with Amazon Prime's charge, Escape closes it, and Pace reads the sentence", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const twelfth = day(page, "12 Oct: ₹1,499.00");
	await twelfth.click();
	const popover = dayPopover(page, "Mon, 12 Oct");
	await expect(popover).toBeVisible();
	await expect(popover).toContainText("Amazon Prime");
	await expect(popover).toContainText("₹1,499.00");
	await expect(
		popover.getByRole("link", { name: "Open 12 Oct in Transactions" }),
	).toBeVisible();

	// A press on another day shows that day; Escape closes and keeps focus on the bar.
	await day(page, "19 Oct: ₹640.00").click();
	await expect(dayPopover(page, "Mon, 19 Oct")).toBeVisible();
	await expect(dayPopover(page, "Mon, 12 Oct")).toHaveCount(0);
	await twelfth.click();
	await expect(popover).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(popover).toBeHidden();
	await expect(twelfth).toBeFocused();

	await page
		.getByRole("radio", { name: "Pace" })
		.locator("xpath=ancestor::label[1]")
		.click();
	await expect(
		page.getByText(
			"By day 31 you had spent ₹31,168.00, ₹3,119.00 more than by the same day in September.",
		),
	).toBeVisible();
	await expect(strip(page)).toHaveCount(0);
	await expect(page.getByText("September", { exact: true })).toBeVisible();
});

// AC-F08-18 (Free half), BR-F08-14, D-654: a Free user's heat map is the locked card.
test("a Free user sees the heat map's locked card, and the page never asks for the map", async ({
	page,
}) => {
	const heatmap = [] as string[];
	page.on("request", (request) => {
		if (new URL(request.url()).pathname.startsWith("/api/analytics/heatmap")) {
			heatmap.push(request.url());
		}
	});
	await userWithGolden(page, OCTOBER);
	await expect(
		page.getByRole("heading", { name: "Part of Daybook Premium" }),
	).toBeVisible();
	await expect(
		page.getByText("See every day of spending on a calendar heat map."),
	).toBeVisible();
	await expect(
		page.getByRole("img", { name: "Sample picture, not your data" }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Upgrade" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Compare plans" })).toHaveAttribute(
		"href",
		"/settings/billing#compare",
	);
	// Moving through months still never asks for it.
	await page.getByRole("button", { name: "Previous month" }).click();
	await expect(page.getByText("Spent in September 2026")).toBeVisible();
	await page.waitForLoadState("networkidle");
	expect(heatmap).toEqual([]);
});

// BR-F08-01, AC-F08-24, AC-F08-25: the month in the URL, the control and its menu.
test("the month control moves through months, keeps the month in the address and history, and its menu lists the figures", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await expect(monthControl(page)).toHaveText("October 2026");

	await page.getByRole("button", { name: "Previous month" }).click();
	await expect(page).toHaveURL(/\?month=2026-09$/);
	await expect(page.getByText("Spent in September 2026")).toBeVisible();
	await expect(
		page.getByRole("link", { name: "₹28,049.00, open these Transactions" }),
	).toBeVisible();
	// September is the first month with a Transaction.
	await expect(
		page.getByRole("button", { name: "Previous month" }),
	).toBeDisabled();

	await page.getByRole("button", { name: "Next month" }).click();
	await expect(page).toHaveURL(/\?month=2026-10$/);
	await page.getByRole("button", { name: "Next month" }).click();
	await expect(page).toHaveURL(/\?month=2026-11$/);
	await expect(
		page.getByText("Spent in November 2026", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "₹18,420.00, open these Transactions" }),
	).toBeVisible();

	await page.goBack();
	await expect(page).toHaveURL(/\?month=2026-10$/);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();

	await monthControl(page).click();
	const menu = page.getByRole("dialog", { name: "Choose a month" });
	await expect(menu).toBeVisible();
	await expect(
		menu.getByRole("option", { name: "September 2026, ₹28,049" }),
	).toBeVisible();
	await expect(
		menu.getByRole("option", { name: "October 2026, ₹31,168" }),
	).toBeVisible();
	await menu.getByRole("option", { name: "September 2026, ₹28,049" }).click();
	await expect(menu).toBeHidden();
	await expect(page).toHaveURL(/\?month=2026-09$/);
});

// BR-F08-01, D-645: with no month, the page shows the current one and writes nothing to the URL.
test("with no month in the address, the page shows the current month", async ({
	page,
}) => {
	await userWithGolden(page, "/dashboard");
	await expect(monthControl(page)).toContainText(monthName(currentMonth()));
	await expect(page).toHaveURL(/\/dashboard$/);
});

// BR-F08-02, D-645: a month the API would refuse says so and shows the current month.
test("an invalid month in the address shows a notice and the current month", async ({
	page,
}) => {
	await userWithGolden(page, "/dashboard?month=2026-13");
	const notice = page.getByText(
		"Some filters in this link weren't valid and were removed.",
	);
	await expect(notice).toBeVisible();
	await expect(monthControl(page)).toContainText(monthName(currentMonth()));
	await expect(page).not.toHaveURL(/month=/);
	await page.getByRole("button", { name: "Dismiss" }).click();
	await expect(notice).toBeHidden();
});

// AC-F08-22, BR-F08-33, D-644: one failed read fails the summary and every finance widget.
test("when the dashboard read fails, the summary and widgets say so, the pills and the heat map card stay, and Retry asks once more", async ({
	page,
}) => {
	await userWithGolden(page, "/dashboard?month=2026-09");
	let failing = true;
	const reads: string[] = [];
	await page.route("**/api/dashboard?month=2026-10", (route) => {
		reads.push(route.request().url());
		return failing ?
				route.fulfill({
					status: 500,
					body: "{}",
					contentType: "application/json",
				})
			:	route.continue();
	});
	await page.getByRole("button", { name: "Next month" }).click();
	await expect(page.getByText("This could not be loaded.").first()).toBeVisible({
		timeout: 40_000,
	});
	await expect(
		page.getByText("Check your connection and try again.").first(),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Retry" }).first()).toBeVisible();
	await expect(page.getByRole("radio", { name: "Overview" })).toBeVisible();
	await expect(page.getByRole("button", { name: "New view" })).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Part of Daybook Premium" }),
	).toBeVisible();

	const before = reads.length;
	failing = false;
	await page.getByRole("button", { name: "Retry" }).first().click();
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await expect(page.getByText("This could not be loaded.")).toHaveCount(0);
	// One press asks for the read once, not once per widget.
	expect(reads.length - before).toBe(1);
});

// STATE-5, BR-F08-04: the first HTML already holds the month.
test("the server's first HTML holds October's summary and widgets, and the browser asks for none of it", async ({
	page,
	browser,
}) => {
	await userWithGolden(page, "/dashboard?month=2026-09");
	const reads: string[] = [];
	page.on("request", (request) => {
		const path = new URL(request.url()).pathname;
		if (path === "/api/dashboard" || path === "/api/layout") {
			reads.push(
				`${request.method()} ${path}${new URL(request.url()).search}`,
			);
		}
	});
	await page.goto(OCTOBER);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await page.waitForLoadState("networkidle");
	expect(reads).toEqual([]);

	const bare = await browser.newContext({
		storageState: await page.context().storageState(),
		javaScriptEnabled: false,
		timezoneId: "Asia/Kolkata",
		locale: "en-IN",
	});
	try {
		const server = await bare.newPage();
		await server.goto(OCTOBER);
		await expect(server.getByText("Spent in October 2026")).toBeVisible();
		await expect(
			server.getByRole("link", {
				name: "₹31,168.00, open these Transactions",
			}),
		).toBeVisible();
		await expect(
			widget(server, "Budgets").getByRole("link", { name: /^Food, Over by/ }),
		).toBeVisible();
		await expect(
			widget(server, "Recent Transactions")
				.getByRole("link", { name: /^Swiggy, Food/ })
				.first(),
		).toBeVisible();
	} finally {
		await bare.close();
	}
});

// STATE-5: a month is read once, and a month already read comes from the cache.
test("another month is read once, and going back to a month already read asks for nothing", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const reads: string[] = [];
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.pathname === "/api/dashboard") reads.push(url.search);
	});
	await page.getByRole("button", { name: "Previous month" }).click();
	await expect(page.getByText("Spent in September 2026")).toBeVisible();
	expect(reads).toEqual(["?month=2026-09"]);

	await page.getByRole("button", { name: "Next month" }).click();
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await page.goBack();
	await expect(page.getByText("Spent in September 2026")).toBeVisible();
	expect(reads).toEqual(["?month=2026-09"]);
});

// AC-F08-34, D-656: no connection and nothing saved for the month.
test("offline, a month never read says so with no Retry, and loads when the connection returns", async ({
	page,
	context,
}) => {
	await userWithGolden(page, OCTOBER);
	await context.setOffline(true);
	try {
		await page.getByRole("button", { name: "Previous month" }).click();
		await expect(page.getByText("You're offline.").first()).toBeVisible();
		await expect(
			page
				.getByText(
					"This month isn't saved on this device. It loads when you're back online.",
				)
				.first(),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
		// The pills and the heat map card stay.
		await expect(page.getByRole("radio", { name: "Overview" })).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Part of Daybook Premium" }),
		).toBeVisible();
	} finally {
		await context.setOffline(false);
	}
	await expect(page.getByText("Spent in September 2026")).toBeVisible();
	await expect(page.getByText("You're offline.")).toHaveCount(0);
});

// BR-F08-26: a link into the page from another opens it in the same month the link names.
test("opening the page from the sidebar and returning from Transactions keeps the page working", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Transactions" })
		.click();
	await expect(page).toHaveURL(/\/transactions/);
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Dashboard" })
		.click();
	await expect(page).toHaveURL(/\/dashboard/);
	await expect(
		page.getByRole("heading", { level: 1, name: "Dashboard" }),
	).toBeVisible();
	await open(page, OCTOBER);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
});
