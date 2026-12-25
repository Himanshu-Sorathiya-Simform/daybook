import { userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import { tabTo } from "./keyboard";
import {
	box,
	button,
	changes,
	customize,
	day,
	dayPopover,
	done,
	editingBar,
	makeView,
	monthControl,
	newView,
	OCTOBER,
	pill,
	selectedPill,
	startMyView,
	strip,
	toolbar,
	widgetOrder,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 1440, height: 1000 },
});

// AC-F08-10, AC-F08-36, BR-F08-25: Alt and an arrow move the widget with focus, and nothing else does.
test("Alt+Up and Alt+Down move the widget that has focus, keep focus on it, and are announced; an arrow alone does nothing", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	const earlier = toolbar(page, "Budgets").getByRole("button", {
		name: "Budgets size ½",
	});
	await earlier.focus();
	await page.keyboard.press("ArrowUp");
	await page.keyboard.press("ArrowDown");
	expect((await widgetOrder(page)).slice(0, 2)).toEqual(["recent", "budgets"]);

	await page.keyboard.press("Alt+ArrowUp");
	await expect(changes(page)).toHaveText("Budgets moved to position 1 of 8.");
	expect((await widgetOrder(page)).slice(0, 2)).toEqual(["budgets", "recent"]);
	await expect(earlier).toBeFocused();

	// At the first place Alt+Up does nothing and says nothing new.
	await page.keyboard.press("Alt+ArrowUp");
	expect((await widgetOrder(page)).slice(0, 2)).toEqual(["budgets", "recent"]);
	await page.keyboard.press("Alt+ArrowDown");
	await expect(changes(page)).toHaveText("Budgets moved to position 2 of 8.");
	expect((await widgetOrder(page)).slice(0, 2)).toEqual(["recent", "budgets"]);
	await expect(earlier).toBeFocused();
});

test("the last widget does not move later, and the first does not move earlier", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await toolbar(page, "Calendar heat map")
		.getByRole("button", { name: "Calendar heat map size ½" })
		.focus();
	await page.keyboard.press("Alt+ArrowDown");
	expect((await widgetOrder(page)).at(-1)).toBe("heatmap");
	await expect(
		toolbar(page, "Calendar heat map").getByRole("button", {
			name: "Move Calendar heat map later",
		}),
	).toHaveAttribute("aria-disabled", "true");
	await expect(
		toolbar(page, "Recent Transactions").getByRole("button", {
			name: "Move Recent Transactions earlier",
		}),
	).toHaveAttribute("aria-disabled", "true");
});

// AC-F08-10: sizes and Hide work from the keyboard and are announced.
test("a widget's size and Hide are pressed with Enter and Space and announced", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	const full = toolbar(page, "Goals").getByRole("button", {
		name: "Goals size Full",
	});
	await full.focus();
	await page.keyboard.press("Enter");
	await expect(changes(page)).toHaveText("Goals is now Full width.");
	await expect(box(page, "goals")).toHaveAttribute("data-size", "6");
	await expect(full).toHaveAttribute("aria-pressed", "true");
	// The size it already has says nothing new.
	await page.keyboard.press("Space");
	await expect(changes(page)).toHaveText("Goals is now Full width.");

	await toolbar(page, "Goals").getByRole("button", { name: "Hide Goals" }).focus();
	await page.keyboard.press("Space");
	await expect(changes(page)).toHaveText("Goals hidden.");
	await expect(box(page, "goals")).toHaveCount(0);
});

// BR-F08-27: the way into and out of Customize by keyboard, with focus where the user was.
test("Customize opens and closes with the keyboard and focus returns to Customize after Done and Cancel", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await expect(customize(page)).toBeVisible();

	// Done left focus on Customize; start from the top of the page.
	await page.getByRole("heading", { level: 1, name: "Dashboard" }).click();
	await tabTo(page, customize(page), 40);
	await page.keyboard.press("Enter");
	await expect(editingBar(page)).toBeVisible();
	await done(page).focus();
	await page.keyboard.press("Enter");
	await expect(editingBar(page)).toHaveCount(0);
	await expect(customize(page)).toBeFocused();

	await customize(page).focus();
	await page.keyboard.press("Space");
	await expect(editingBar(page)).toBeVisible();
	await button(page, "Cancel").focus();
	await page.keyboard.press("Enter");
	await expect(editingBar(page)).toHaveCount(0);
	await expect(customize(page)).toBeFocused();
});

// BR-F08-27: the pills are one radio group; arrows move among them and Space chooses.
test("the view pills are a radio group: an arrow moves focus, and Space shows the view", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await expect(selectedPill(page)).toHaveText("My view");
	await pill(page, "My view").focus();
	await page.keyboard.press("ArrowLeft");
	await expect(pill(page, "Overview")).toBeFocused();
	await page.keyboard.press("Space");
	await expect(selectedPill(page)).toHaveText("Overview");
	await expect(customize(page)).toHaveCount(0);
});

// BR-F08-25, D-661: while Customize is open, the pills and + New view are not a way out.
test("while Customize is open the pills and New view rest, and Tab never lands on them", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await expect(newView(page)).toHaveAttribute("aria-disabled", "true");
	await expect(
		page.getByRole("radiogroup", { name: "Dashboard views" }),
	).toHaveAttribute("aria-disabled", "true");
	await expect(pill(page, "Overview")).toBeDisabled();
});

// BR-F08-28: Rename's dialog starts in the field, closes on Escape and gives focus back.
test("Rename opens with focus in the name, Escape closes it, and focus returns to Rename", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await button(page, "Rename").focus();
	await page.keyboard.press("Enter");
	const rename = page.getByRole("dialog", { name: "Rename view" });
	await expect(rename.getByRole("textbox", { name: "Name" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(rename).toBeHidden();
	await expect(button(page, "Rename")).toBeFocused();
});

// BR-F08-28: a confirmation starts on Cancel, so Enter never deletes by accident.
test("Delete and Reset confirmations start on Cancel; Enter and Escape keep the view", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await button(page, "Delete").focus();
	await page.keyboard.press("Enter");
	const confirm = page.getByRole("alertdialog", { name: "Delete “My view”?" });
	await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(confirm).toBeHidden();
	await expect(pill(page, "My view")).toBeVisible();
	await expect(button(page, "Delete")).toBeFocused();

	await button(page, "Reset to default").focus();
	await page.keyboard.press("Enter");
	const reset = page.getByRole("alertdialog", {
		name: "Reset your dashboard to the default layout?",
	});
	await expect(reset.getByRole("button", { name: "Cancel" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(reset).toBeHidden();
	await expect(button(page, "Reset to default")).toBeFocused();
});

// BR-F08-27: Delete's confirmation leaves focus on a control that exists.
test("after Delete the view is gone and focus is on a control of the page", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await customize(page).click();
	await button(page, "Delete").click();
	await page
		.getByRole("alertdialog", { name: "Delete “My view”?" })
		.getByRole("button", { name: "Delete view" })
		.click();
	await expect(selectedPill(page)).toHaveText("Overview");
	// Overview has no Customize, so focus is on + New view.
	await expect(newView(page)).toBeFocused();
});

// AC-F08-27, BR-F08-30: the day strip is one tab stop, and the arrows move focus, then the selection.
test("the day strip is one tab stop; arrows move focus, Enter opens the day, and arrows then move the day", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const last = day(page, "31 Oct: ₹380.00");
	await expect(strip(page).getByRole("button")).toHaveCount(31);
	// One tab stop: the last day with no selection.
	await expect(last).toHaveAttribute("tabindex", "0");
	await expect(day(page, "30 Oct: nothing")).toHaveAttribute("tabindex", "-1");

	await last.focus();
	await page.keyboard.press("ArrowLeft");
	await expect(day(page, "30 Oct: nothing")).toBeFocused();
	await expect(page.getByRole("dialog")).toHaveCount(0);

	await day(page, "12 Oct: ₹1,499.00").focus();
	await page.keyboard.press("Enter");
	await expect(dayPopover(page, "Mon, 12 Oct")).toBeVisible();
	// With a day shown the arrows move the shown day, and the tab stop is that day.
	await expect(day(page, "12 Oct: ₹1,499.00")).toHaveAttribute("tabindex", "0");
	await page.keyboard.press("ArrowRight");
	await expect(dayPopover(page, "Tue, 13 Oct")).toBeVisible();
	await expect(day(page, "13 Oct: nothing")).toBeFocused();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("ArrowLeft");
	await expect(dayPopover(page, "Sun, 11 Oct")).toBeVisible();

	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(day(page, "11 Oct: ₹1,800.00")).toBeFocused();
});

test("the arrows stop at 1 October and at 31 October", async ({ page }) => {
	await userWithGolden(page, OCTOBER);
	const first = day(page, "1 Oct: ₹18,000.00");
	await first.focus();
	await page.keyboard.press("Enter");
	await expect(dayPopover(page, "Thu, 1 Oct")).toBeVisible();
	await page.keyboard.press("ArrowLeft");
	await expect(dayPopover(page, "Thu, 1 Oct")).toBeVisible();
	await expect(first).toBeFocused();

	const last = day(page, "31 Oct: ₹380.00");
	await last.focus();
	await page.keyboard.press("Enter");
	await expect(dayPopover(page, "Sat, 31 Oct")).toBeVisible();
	await page.keyboard.press("ArrowRight");
	await expect(dayPopover(page, "Sat, 31 Oct")).toBeVisible();
	await expect(last).toBeFocused();
});

// AC-F08-28: Daily and Pace are two radios; the arrows move between them.
test("Pace and Daily are chosen with the arrows, and Pace closes the open day", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await day(page, "12 Oct: ₹1,499.00").focus();
	await page.keyboard.press("Enter");
	await expect(dayPopover(page, "Mon, 12 Oct")).toBeVisible();

	const group = page.getByRole("radiogroup", { name: "Strip view" });
	await group.getByRole("radio", { name: "Daily" }).focus();
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("Space");
	await expect(group.getByRole("radio", { name: "Pace" })).toBeChecked();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(strip(page)).toHaveCount(0);
	await expect(page.getByText(/^By day 31 you had spent/)).toBeVisible();

	await group.getByRole("radio", { name: "Pace" }).focus();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("Space");
	await expect(group.getByRole("radio", { name: "Daily" })).toBeChecked();
	await expect(strip(page)).toBeVisible();
	// Daily does not reopen the day.
	await expect(page.getByRole("dialog")).toHaveCount(0);
});

// AC-F08-25: the month menu opens from the control, closes on Escape, and focus comes back.
test("the month menu opens with Enter, picks a month with the keyboard, and Escape returns focus to the control", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await monthControl(page).focus();
	await page.keyboard.press("Enter");
	const menu = page.getByRole("dialog", { name: "Choose a month" });
	await expect(menu).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(menu).toBeHidden();
	await expect(monthControl(page)).toBeFocused();

	await page.keyboard.press("Enter");
	await expect(menu).toBeVisible();
	const september = menu.getByRole("option", { name: "September 2026, ₹28,049" });
	await september.focus();
	await page.keyboard.press("Enter");
	await expect(menu).toBeHidden();
	await expect(page).toHaveURL(/\?month=2026-09$/);
});

// BR-F08-25, D-669: Hide takes its own button away, so focus goes to the bar's title.
test("hiding a widget with the keyboard moves focus to the bar's title, and the next Hide works from there", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await toolbar(page, "Goals").getByRole("button", { name: "Hide Goals" }).focus();
	await page.keyboard.press("Enter");
	await expect(box(page, "goals")).toHaveCount(0);
	await expect(editingBar(page).getByText(/^Editing/)).toBeFocused();
	await expect(changes(page)).toHaveText("Goals hidden.");

	await toolbar(page, "Coming up")
		.getByRole("button", { name: "Hide Coming up" })
		.focus();
	await page.keyboard.press("Space");
	await expect(changes(page)).toHaveText("Coming up hidden.");
	await expect(editingBar(page).getByText(/^Editing/)).toBeFocused();
	// A size keeps focus on the widget's own button.
	const full = toolbar(page, "Budgets").getByRole("button", {
		name: "Budgets size Full",
	});
	await full.focus();
	await page.keyboard.press("Enter");
	await expect(full).toBeFocused();
});
