import { userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import {
	addBack,
	box,
	button,
	changes,
	customize,
	done,
	editingBar,
	expectWrites,
	hideWidget,
	layoutRequests,
	layoutWrites,
	makeView,
	newView,
	OCTOBER,
	OVERVIEW_ORDER,
	pill,
	selectedPill,
	settleSaves,
	startMyView,
	storedViews,
	toolbar,
	widgetOrder,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

const OFFLINE = "You are offline. Connect to save.";

// BR-F08-22, D-667: views are saved online only, so Customize and New view rest offline.
test("offline, Customize and + New view rest with the reason under the pills, and the pills still switch views", async ({
	page,
	context,
}) => {
	await userWithGolden(page, OCTOBER);
	await makeView(page);
	await expect(customize(page)).toBeVisible();
	await expect(page.getByText(OFFLINE)).toHaveCount(0);

	await context.setOffline(true);
	try {
		await expect(page.getByText(OFFLINE)).toBeVisible();
		await expect(customize(page)).toHaveAttribute("aria-disabled", "true");
		await expect(newView(page)).toHaveAttribute("aria-disabled", "true");
		await expect(newView(page)).toHaveAccessibleDescription(OFFLINE);
		await expect(customize(page)).toHaveAccessibleDescription(OFFLINE);

		// A press on a resting control does nothing.
		await customize(page).click({ force: true });
		await newView(page).click({ force: true });
		await expect(editingBar(page)).toHaveCount(0);
		await expect(page.getByRole("radio")).toHaveCount(4);
		await expect(pill(page, "My view 2")).toHaveCount(0);

		// Viewing is not editing: the pills switch.
		await pill(page, "Overview").click();
		await expect(selectedPill(page)).toHaveText("Overview");
		expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);
		await pill(page, "My view").click();
		await expect(selectedPill(page)).toHaveText("My view");
	} finally {
		await context.setOffline(false);
	}
	await expect(page.getByText(OFFLINE)).toHaveCount(0);
	await expect(customize(page)).not.toHaveAttribute("aria-disabled", "true");
	await expect(newView(page)).not.toHaveAttribute("aria-disabled", "true");
	await customize(page).click();
	await expect(editingBar(page)).toBeVisible();
});

// BR-F08-22, D-667: a connection lost inside Customize rests every editing control but Done.
test("with Customize open, going offline says so in the bar and rests everything but Done, and online lifts it", async ({
	page,
	context,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await hideWidget(page, "Goals");
	await expect(button(page, "+ Goals")).toBeEnabled();

	await context.setOffline(true);
	try {
		await expect(editingBar(page).getByText(OFFLINE)).toBeVisible();
		await expect(
			editingBar(page).getByText(
				"Move with the arrows, size with ⅓ ½ ⅔ Full, hide with ×.",
			),
		).toHaveCount(0);
		for (const name of ["Rename", "Delete", "Reset to default", "Cancel"]) {
			await expect(button(page, name), name).toHaveAttribute(
				"aria-disabled",
				"true",
			);
		}
		await expect(button(page, "+ Goals")).toBeDisabled();
		for (const name of [
			"Hide Budgets",
			"Move Budgets earlier",
			"Move Budgets later",
		]) {
			await expect(
				toolbar(page, "Budgets").getByRole("button", { name }),
				name,
			).toHaveAttribute("aria-disabled", "true");
		}
		// The sizes are toggle buttons: really disabled.
		for (const size of ["⅓", "½", "⅔", "Full"]) {
			await expect(
				toolbar(page, "Budgets").getByRole("button", {
					name: `Budgets size ${size}`,
				}),
			).toBeDisabled();
		}
		// Nothing changes with a forced press, a click on a chip, or Alt and an arrow.
		await toolbar(page, "Budgets")
			.getByRole("button", { name: "Move Budgets earlier" })
			.click({ force: true });
		await button(page, "Rename").click({ force: true });
		await expect(page.getByRole("dialog", { name: "Rename view" })).toHaveCount(
			0,
		);
		await toolbar(page, "Budgets")
			.getByRole("button", { name: "Budgets size Full" })
			.focus();
		await page.keyboard.press("Alt+ArrowUp");
		await page.keyboard.press("Alt+ArrowDown");
		expect((await widgetOrder(page))[0]).toBe("recent");
		expect((await widgetOrder(page))[1]).toBe("budgets");
		await expect(box(page, "budgets")).toHaveAttribute("data-size", "3");
		await expect(done(page)).toBeEnabled();
	} finally {
		await context.setOffline(false);
	}
	await expect(editingBar(page).getByText(OFFLINE)).toHaveCount(0);
	await expect(button(page, "Rename")).not.toHaveAttribute(
		"aria-disabled",
		"true",
	);
	await expect(button(page, "+ Goals")).toBeEnabled();
	await addBack(page, "Goals");
	await expect(changes(page)).toHaveText("Goals added.");
});

// BR-F08-22, D-667: Done is the way out, offline too.
test("offline, Done leaves Customize and keeps the edits on screen, and they are saved when the connection returns", async ({
	page,
	context,
}) => {
	test.slow();
	// The page's clock jumps past the save's wait, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await customize(page).click();
	await hideWidget(page, "Investments");
	await context.setOffline(true);
	try {
		await done(page).click();
		await expect(editingBar(page)).toHaveCount(0);
		await expect(box(page, "investments")).toHaveCount(0);
		await expect(page.getByText(OFFLINE)).toBeVisible();
		// Nothing is sent while there is no connection, well past the one second's wait.
		await settleSaves(page, 2500);
		expect(writes).toHaveLength(1);
	} finally {
		await context.setOffline(false);
	}

	await expectWrites(writes, 2);
	expect(writes[1]!.status).toBe(200);
	expect(writes[1]!.body.views).toHaveLength(1);
	const [mine] = await storedViews(page);
	expect(mine!.widgets.find((each) => each.id === "investments")).toMatchObject({
		hidden: true,
	});
});

// BR-F08-22: a send that comes due offline is held, and one goes when the connection returns.
test("an edit made, then the connection lost inside the second's wait, sends nothing offline and one send online", async ({
	page,
	context,
}) => {
	test.slow();
	// The page's clock jumps past the save's wait, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	const sent = layoutRequests(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await customize(page).click();
	await hideWidget(page, "Coming up");
	await context.setOffline(true);
	try {
		await settleSaves(page, 3000);
		expect(sent).toHaveLength(1);
	} finally {
		await context.setOffline(false);
	}
	await expectWrites(writes, 2);
	await settleSaves(page, 2500);
	expect(sent).toHaveLength(2);
	await expect
		.poll(async () =>
			(await storedViews(page))[0]!.widgets.find(
				(each) => each.id === "upcoming",
			),
		)
		.toMatchObject({ hidden: true });
	// The edit is still on screen, with Customize open.
	await expect(box(page, "upcoming")).toHaveCount(0);
	await expect(editingBar(page)).toBeVisible();
});
