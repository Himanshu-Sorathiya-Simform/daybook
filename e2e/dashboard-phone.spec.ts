import { type Locator } from "@playwright/test";

import { scrollsSideways } from "./budgets";
import { open, userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import {
	box,
	button,
	customize,
	day,
	dayPopover,
	done,
	editingBar,
	expectWrites,
	hideWidget,
	layoutWrites,
	makeView,
	monthControl,
	newView,
	OCTOBER,
	pill,
	pills,
	selectedPill,
	sizeWidget,
	startMyView,
	strip,
	toolbar,
	widgetOrder,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 390, height: 780 },
	hasTouch: true,
});

/** Every box of `targets` is at least 44 px tall, as a thumb needs, and inside the window. */
async function expectTouchTargets(targets: Locator, width = 390) {
	const count = await targets.count();
	expect(count).toBeGreaterThan(0);
	for (let index = 0; index < count; index++) {
		const target = targets.nth(index);
		const rect = await target.boundingBox();
		const name = await target.evaluate(
			(element) =>
				element.getAttribute("aria-label") ?? element.textContent ?? "",
		);
		expect(rect?.height ?? 0, name).toBeGreaterThanOrEqual(44);
		expect((rect?.x ?? 0) + (rect?.width ?? 0), name).toBeLessThanOrEqual(
			width + 0.5,
		);
	}
}

// AC-F08-31, D-635, D-629: below 640 px of grid width there is one column and every widget is full width.
test("on a phone the widgets are one column, full width, in Overview's order, and the page never scrolls sideways", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await expect(page.locator("[data-columns]").first()).toHaveAttribute(
		"data-columns",
		"1",
	);
	const grid = await page.locator("[data-columns]").first().boundingBox();
	let top = -1;
	for (const id of [
		"recent",
		"budgets",
		"categories",
		"incomeExpenses",
		"goals",
		"upcoming",
		"investments",
		"heatmap",
	]) {
		const rect = await box(page, id).boundingBox();
		expect(rect, id).not.toBeNull();
		expect(Math.round(rect!.width), id).toBe(Math.round(grid!.width));
		// Each below the one before.
		expect(rect!.y, id).toBeGreaterThan(top);
		top = rect!.y;
	}
	expect(await scrollsSideways(page)).toBe(false);
});

// AC-F08-31: the breakpoint is the grid's own width, not the window's.
test("the grid goes to six columns when its own width passes 640 px", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const grid = page.locator("[data-columns]").first();
	await expect(grid).toHaveAttribute("data-columns", "1");
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(grid).toHaveAttribute("data-columns", "6");
	await page.setViewportSize({ width: 600, height: 900 });
	await expect(grid).toHaveAttribute("data-columns", "1");
	expect(await scrollsSideways(page)).toBe(false);
});

// D-512 family: 44 px targets for the page's own controls.
test("the month control, the pills, + New view and Customize are 44 px tall and fit the window", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await expectTouchTargets(page.getByRole("button", { name: "Previous month" }));
	await expectTouchTargets(page.getByRole("button", { name: "Next month" }));
	await expectTouchTargets(monthControl(page));
	await expectTouchTargets(pills(page).getByRole("radio"));
	await expectTouchTargets(newView(page));
	await expectTouchTargets(customize(page));
	expect(await scrollsSideways(page)).toBe(false);
});

// BR-F08-30: the day strip fits 31 days in a phone's width, and a tap opens the popover inside the window.
test("the day strip fits, a tapped day opens the popover inside the window, and a tap outside closes it", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const rect = await strip(page).boundingBox();
	expect(rect!.x + rect!.width).toBeLessThanOrEqual(390);
	await day(page, "12 Oct: ₹1,499.00").tap();
	const popover = dayPopover(page, "Mon, 12 Oct");
	await expect(popover).toBeVisible();
	await expect(popover).toContainText("Amazon Prime");
	const shown = await popover.boundingBox();
	expect(shown!.x).toBeGreaterThanOrEqual(0);
	expect(shown!.x + shown!.width).toBeLessThanOrEqual(390);
	expect(await scrollsSideways(page)).toBe(false);
	await page.getByRole("heading", { level: 1, name: "Dashboard" }).tap();
	await expect(popover).toBeHidden();

	// The last day, whose popover would run off the right edge, stays inside too.
	await day(page, "31 Oct: ₹380.00").tap();
	const last = await dayPopover(page, "Sat, 31 Oct").boundingBox();
	expect(last!.x + last!.width).toBeLessThanOrEqual(390);
	expect(last!.x).toBeGreaterThanOrEqual(0);
});

// BR-F08-25, D-664: Customize on a phone puts each toolbar above its widget, with 44 px buttons.
test("Customize on a phone: the bar and every toolbar fit, buttons are 44 px, and tapping edits", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	const bar = await editingBar(page).boundingBox();
	expect(bar!.x + bar!.width).toBeLessThanOrEqual(390);
	await expectTouchTargets(editingBar(page).getByRole("button"));
	await expect(page.locator("[data-room]").first()).toBeVisible();
	await expectTouchTargets(toolbar(page, "Budgets").getByRole("button"));
	expect(await scrollsSideways(page)).toBe(false);

	await sizeWidget(page, "Budgets", "Full");
	await expect(box(page, "budgets")).toHaveAttribute("data-size", "6");
	await toolbar(page, "Budgets")
		.getByRole("button", { name: "Move Budgets earlier" })
		.tap();
	expect((await widgetOrder(page)).slice(0, 2)).toEqual(["budgets", "recent"]);
	await hideWidget(page, "Investments");
	await expect(box(page, "investments")).toHaveCount(0);
	await expectTouchTargets(page.getByRole("button", { name: /^\+ Investments$/ }));
	expect(await scrollsSideways(page)).toBe(false);
});

// BR-F08-28, D-400: dialogs are sheets from the bottom with 44 px targets.
test("Rename and Delete open as sheets that fit the window, with 44 px buttons", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await button(page, "Rename").tap();
	const rename = page.getByRole("dialog", { name: "Rename view" });
	await expect(rename).toBeVisible();
	const sheet = await rename.boundingBox();
	expect(sheet!.x + sheet!.width).toBeLessThanOrEqual(390);
	expect(sheet!.y + sheet!.height).toBeGreaterThan(700);
	await expectTouchTargets(rename.getByRole("button"));
	await page.keyboard.press("Escape");
	await expect(rename).toBeHidden();

	await button(page, "Delete").tap();
	const confirm = page.getByRole("alertdialog", { name: "Delete “My view”?" });
	await expect(confirm).toBeVisible();
	await expectTouchTargets(confirm.getByRole("button"));
	const asked = await confirm.boundingBox();
	expect(asked!.x + asked!.width).toBeLessThanOrEqual(390);
	await page.keyboard.press("Escape");
});

// AC-F08-15 on a phone: a view made and saved by touch comes back after a reload.
test("a view made by touch is saved and is the first view after a reload", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await newView(page).tap();
	await expect(selectedPill(page)).toHaveText("My view");
	await toolbar(page, "Goals").getByRole("button", { name: "Hide Goals" }).tap();
	await done(page).tap();
	await expectWrites(writes, 1);
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");
	await expect(box(page, "goals")).toHaveCount(0);
	await pill(page, "Overview").tap();
	await expect(box(page, "goals")).toHaveCount(1);
});

// BR-F08-22, D-667: the offline reason fits on a phone.
test("offline on a phone, the reason shows under the pills and fits the window", async ({
	page,
	context,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await context.setOffline(true);
	try {
		const reason = page.getByText("You are offline. Connect to save.");
		await expect(reason).toBeVisible();
		const rect = await reason.boundingBox();
		expect(rect!.x).toBeGreaterThanOrEqual(0);
		expect(rect!.x + rect!.width).toBeLessThanOrEqual(390);
		expect(await scrollsSideways(page)).toBe(false);
	} finally {
		await context.setOffline(false);
	}
});
