import { open, userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import {
	box,
	button,
	customize,
	done,
	editingBar,
	expectWrites,
	hideWidget,
	layoutRequests,
	layoutWrites,
	makeView,
	newView,
	notice,
	OCTOBER,
	openOnOtherDevice,
	OVERVIEW_ORDER,
	pill,
	selectedPill,
	settleSaves,
	storedViews,
	widgetOrder,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 1440, height: 1000 },
});

/** A moment well before any change made now, for a device whose clock is behind. */
const OLDER = new Date("2026-01-01T09:00:00.000Z");

// BR-F08-22, BR-F08-23, OFF-8: the later change wins, and the device that lost shows what won.
test("an older change from a device whose clock is behind loses, and the page shows the stored view", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	// Another device hides Goals in the same view, and its change is stored.
	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await pill(other, "My view").click();
		await customize(other).click();
		await hideWidget(other, "Goals");
		await done(other).click();
		await expect
			.poll(async () =>
				(await storedViews(page))[0]!.widgets.find(
					(each) => each.id === "goals",
				),
			)
			.toMatchObject({ hidden: true });
	} finally {
		await context.close();
	}

	// This device still shows Goals. Its clock is behind, so its change is older than the stored one.
	await expect(box(page, "goals")).toHaveCount(1);
	await page.clock.setFixedTime(OLDER);
	await customize(page).click();
	await hideWidget(page, "Recent Transactions");
	await done(page).click();
	await expectWrites(writes, 2);
	expect(writes[1]!.status).toBe(200);

	// The answer says "not applied" and holds the stored view: it replaces what is on screen.
	await expect(box(page, "goals")).toHaveCount(0);
	await expect(box(page, "recent")).toHaveCount(1);
	const [mine] = await storedViews(page);
	expect(mine!.widgets.find((each) => each.id === "recent")).toMatchObject({
		hidden: false,
	});
	// No further send follows: the screen now is what the server holds.
	await settleSaves(page, 2500);
	expect(writes).toHaveLength(2);
});

// BR-F08-22, D-666: a view deleted on another device, found out by a save.
test("a view deleted on another device, edited here with an older clock, leaves with a notice and Overview shows", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await pill(other, "My view").click();
		await customize(other).click();
		await button(other, "Delete").click();
		await other
			.getByRole("alertdialog", { name: "Delete “My view”?" })
			.getByRole("button", { name: "Delete view" })
			.click();
		await expect.poll(() => storedViews(page)).toEqual([]);
	} finally {
		await context.close();
	}

	await page.clock.setFixedTime(OLDER);
	await customize(page).click();
	await hideWidget(page, "Goals");
	await expectWrites(writes, 2);

	await expect(
		notice(page, "This view was deleted on another device."),
	).toBeVisible();
	await expect(selectedPill(page)).toHaveText("Overview");
	await expect(pill(page, "My view")).toHaveCount(0);
	await expect(editingBar(page)).toHaveCount(0);
	expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);
	await settleSaves(page, 2500);
	expect(writes).toHaveLength(2);
});

// BR-F08-27: a view deleted elsewhere and found on a reload.
test("a view deleted on another device is gone from a reload, and Overview shows", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");

	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await pill(other, "My view").click();
		await customize(other).click();
		await button(other, "Delete").click();
		await other
			.getByRole("alertdialog", { name: "Delete “My view”?" })
			.getByRole("button", { name: "Delete view" })
			.click();
		await expect.poll(() => storedViews(page)).toEqual([]);
	} finally {
		await context.close();
	}

	// This device's cookie still names the view; the page shows Overview and drops the name.
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("Overview");
	await expect(pill(page, "My view")).toHaveCount(0);
	const cookie = (await page.context().cookies()).find(
		(each) => each.name === "daybook_view_dashboard",
	);
	expect(cookie?.value ?? "overview").toBe("overview");
});

// BR-F08-22, D-641: a send that fails reads the views again and shows the server's.
test("a failed save shows the toast and the page goes back to the views the server holds", async ({
	page,
}) => {
	test.slow();
	// The page's clock jumps past the save's wait and any retry, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	const requests = layoutRequests(page);
	await page.route("**/api/layout", (route) =>
		route.request().method() === "PUT" ?
			route.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ error: { code: "internal" } }),
			})
		:	route.continue(),
	);
	await newView(page).click();
	await done(page).click();
	await expect(
		notice(page, "Your dashboard layout couldn't be saved."),
	).toBeVisible({
		timeout: 20_000,
	});
	expect(requests).toHaveLength(1);
	// The server holds no view: the one that could not be saved is gone and Overview shows.
	await expect(pill(page, "My view")).toHaveCount(0);
	await expect(selectedPill(page)).toHaveText("Overview");
	await expect(editingBar(page)).toHaveCount(0);
	expect(await storedViews(page)).toEqual([]);
	// The failure is not retried by itself.
	await settleSaves(page, 3000);
	expect(requests).toHaveLength(1);

	await page.unroute("**/api/layout");
	await makeView(page);
	await expect.poll(async () => (await storedViews(page)).length).toBe(1);
});

test("a save that never reaches the server fails the same way, and an edit made afterwards saves", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await page.route("**/api/layout", (route) =>
		route.request().method() === "PUT" ?
			route.abort("failed")
		:	route.continue(),
	);
	await customize(page).click();
	await hideWidget(page, "Goals");
	await done(page).click();
	await expect(
		notice(page, "Your dashboard layout couldn't be saved."),
	).toBeVisible({
		timeout: 20_000,
	});
	// The page shows the stored view again: Goals is back.
	await expect(box(page, "goals")).toHaveCount(1);

	await page.unroute("**/api/layout");
	await customize(page).click();
	await hideWidget(page, "Goals");
	await done(page).click();
	await expect
		.poll(async () =>
			(await storedViews(page))[0]!.widgets.find(
				(each) => each.id === "goals",
			),
		)
		.toMatchObject({ hidden: true });
});

// SEC-1, API-4: an ended session fails the save the same way and sends the user nowhere.
test("a save refused with 401 shows the toast", async ({ page }) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	await page.route("**/api/layout", (route) =>
		route.request().method() === "PUT" ?
			route.fulfill({
				status: 401,
				contentType: "application/json",
				body: JSON.stringify({ error: { code: "unauthenticated" } }),
			})
		:	route.continue(),
	);
	await makeView(page);
	await expect(
		notice(page, "Your dashboard layout couldn't be saved."),
	).toBeVisible({
		timeout: 20_000,
	});
});
