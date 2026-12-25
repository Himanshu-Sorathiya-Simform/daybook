import { randomUUIDv7 } from "node:crypto";

import { open, userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import {
	addBack,
	changes,
	customize,
	done,
	editingBar,
	hideWidget,
	layoutRequests,
	layoutWrites,
	makeView,
	moveEarlier,
	newView,
	notice,
	OCTOBER,
	openOnOtherDevice,
	OVERVIEW_ORDER,
	pill,
	pills,
	selectedPill,
	settleSaves,
	sizeWidget,
	startMyView,
	storedViews,
	expectWrites,
	box,
	widgetOrder,
	button,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 1440, height: 1000 },
});

const WITHOUT_INVESTMENTS = OVERVIEW_ORDER.filter((id) => id !== "investments");
const BUDGETS_FIRST = [
	"budgets",
	"recent",
	...WITHOUT_INVESTMENTS.filter((id) => id !== "recent" && id !== "budgets"),
];

// AC-F08-15, AC-F08-20, BR-F08-22, BR-F08-25, BR-F08-27: a view's whole life and its second device.
test("+ New view, move, resize and hide, Done: one save, the same view first after a reload, and a second device sees the pill and opens Overview", async ({
	page,
	browser,
}) => {
	test.slow();
	// The page's clock jumps past the save's wait, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await expect(selectedPill(page)).toHaveText("Overview");
	expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);
	// Overview has nothing to edit: Customize is not there, + New view makes a view of one's own.
	await expect(customize(page)).toHaveCount(0);

	await newView(page).click();
	await expect(selectedPill(page)).toHaveText("My view");
	await expect(editingBar(page)).toContainText("Editing “My view”");
	await expect(
		page.getByText("Overview is ours, so you are editing your own copy of it."),
	).toBeVisible();
	// The copy starts as Overview is.
	expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);

	await moveEarlier(page, "Budgets");
	await expect(changes(page)).toHaveText("Budgets moved to position 1 of 8.");
	await sizeWidget(page, "Budgets", "⅔");
	await expect(changes(page)).toHaveText("Budgets is now ⅔ width.");
	await hideWidget(page, "Investments");
	await expect(changes(page)).toHaveText("Investments hidden.");
	expect(await widgetOrder(page)).toEqual(BUDGETS_FIRST);
	await expect(box(page, "budgets")).toHaveAttribute("data-size", "4");
	await expect(button(page, "+ Investments")).toBeVisible();
	await done(page).click();
	await expect(editingBar(page)).toHaveCount(0);

	// One send for all the edits, a second after the last (BR-F08-22).
	await expectWrites(writes, 1);
	await settleSaves(page, 2500);
	expect(writes).toHaveLength(1);
	const [write] = writes;
	expect(write!.status).toBe(200);
	expect(write!.body.formatVersion).toBe(1);
	expect(write!.body.views).toHaveLength(1);
	const sent = write!.body.views[0]!;
	expect(sent).toMatchObject({ name: "My view", deleted: false });
	expect(sent.id).toMatch(
		/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/,
	);
	expect(Number.isNaN(Date.parse(sent.changedAt))).toBe(false);
	// A hidden widget keeps its place in the stored list.
	expect(sent.widgets.map((each) => each.id)).toEqual([
		"budgets",
		"recent",
		...OVERVIEW_ORDER.slice(2),
	]);
	expect(sent.widgets.find((each) => each.id === "budgets")).toMatchObject({
		size: 4,
		hidden: false,
	});
	expect(sent.widgets.find((each) => each.id === "investments")).toMatchObject({
		hidden: true,
	});
	const stored = await storedViews(page);
	expect(stored.map((each) => each.id)).toEqual([sent.id]);

	// A reload shows the same view first, from this device's cookie, with the same layout.
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");
	expect(await widgetOrder(page)).toEqual(BUDGETS_FIRST);
	await expect(box(page, "budgets")).toHaveAttribute("data-size", "4");
	await expect(customize(page)).toBeVisible();

	// Another device: the pill is there, and Overview is shown, as nothing was chosen there.
	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await expect(selectedPill(other)).toHaveText("Overview");
		await expect(pill(other, "My view")).toBeVisible();
		expect(await widgetOrder(other)).toEqual(OVERVIEW_ORDER);
		await pill(other, "My view").click();
		expect(await widgetOrder(other)).toEqual(BUDGETS_FIRST);
		await expect(box(other, "budgets")).toHaveAttribute("data-size", "4");
		// Its own choice stays on its own device.
		await open(other, OCTOBER);
		await expect(selectedPill(other)).toHaveText("My view");
	} finally {
		await context.close();
	}
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");
});

// BR-F08-22, D-668: only what changed is sent, each send with a key of its own.
test("each send has its own Idempotency-Key and carries only the views that changed", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	await newView(page).click();
	await expect(selectedPill(page)).toHaveText("My view 2");
	await done(page).click();
	await expectWrites(writes, 2);
	// Only the new view went in the second send.
	expect(writes[1]!.body.views.map((each) => each.name)).toEqual(["My view 2"]);

	await pill(page, "My view").click();
	await customize(page).click();
	await hideWidget(page, "Goals");
	await done(page).click();
	await expectWrites(writes, 3);
	expect(writes[2]!.body.views.map((each) => each.name)).toEqual(["My view"]);
	const keys = writes.map((each) => each.key);
	expect(keys.every((key) => /^[0-9a-f-]{36}$/.test(key ?? ""))).toBe(true);
	expect(new Set(keys).size).toBe(3);
	const stored = await storedViews(page);
	expect(stored.map((each) => each.name)).toEqual(["My view", "My view 2"]);
});

// BR-F08-22: nothing is sent while nothing changed.
test("opening and closing Customize with no edit, and switching pills, send nothing", async ({
	page,
}) => {
	// The page's clock jumps past the save's wait, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	const sent = layoutRequests(page);
	await makeView(page);
	await expectWrites(writes, 1);
	await customize(page).click();
	await done(page).click();
	await pill(page, "Overview").click();
	await pill(page, "My view").click();
	await settleSaves(page, 2500);
	expect(sent).toHaveLength(1);
});

// BR-F08-22, D-665: a change made just before leaving is kept.
test("an edit followed at once by a click on another page is saved, and the page shows it on return", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await customize(page).click();
	await hideWidget(page, "Goals");
	await done(page).click();
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Transactions" })
		.click();
	await expect(page).toHaveURL(/\/transactions/);
	await expectWrites(writes, 2);
	expect(writes[1]!.status).toBe(200);
	await expect
		.poll(async () =>
			(await storedViews(page))[0]!.widgets.find(
				(each) => each.id === "goals",
			),
		)
		.toMatchObject({ hidden: true });

	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Dashboard" })
		.click();
	await expect(
		page.getByRole("heading", { level: 1, name: "Dashboard" }),
	).toBeVisible();
	await expect(selectedPill(page)).toHaveText("My view");
	await expect(box(page, "goals")).toHaveCount(0);
});

// BR-F08-22, BR-F08-35: the page hides, a waiting save goes with keepalive.
test("an edit followed at once by a reload is saved by the page's last send", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await customize(page).click();
	await hideWidget(page, "Coming up");
	await page.reload();
	await expect
		.poll(async () =>
			(await storedViews(page))[0]!.widgets.find(
				(each) => each.id === "upcoming",
			),
		)
		.toMatchObject({ hidden: true });
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");
	await expect(box(page, "upcoming")).toHaveCount(0);
});

// BR-F08-25: Cancel puts the view back, and the restored view is saved.
test("Cancel on a view discards the edits and sends the view as it was", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);

	await customize(page).click();
	await hideWidget(page, "Goals");
	await moveEarlier(page, "Budgets");
	await expect(box(page, "goals")).toHaveCount(0);
	await button(page, "Cancel").click();
	await expect(notice(page, "Changes discarded.")).toBeVisible();
	expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);
	await expect(editingBar(page)).toHaveCount(0);
	await expect
		.poll(() =>
			storedViews(page).then((views) =>
				views[0]!.widgets.map((w) => w.hidden),
			),
		)
		.toEqual(OVERVIEW_ORDER.map(() => false));
	// Whatever went out, the stored view is Overview's again.
	const [mine] = await storedViews(page);
	expect(mine!.widgets.map((each) => each.id)).toEqual(OVERVIEW_ORDER);
});

test("Cancel on a view just made discards it, and nothing of it stays on the server", async ({
	page,
}) => {
	test.slow();
	// The page's clock jumps past the save's wait, so the test does not sit through it.
	await page.clock.install();
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	await button(page, "Cancel").click();
	await expect(notice(page, "New view discarded.")).toBeVisible();
	await expect(pill(page, "My view")).toHaveCount(0);
	await expect(selectedPill(page)).toHaveText("Overview");
	await settleSaves(page, 2500);
	expect(await storedViews(page)).toEqual([]);
	await open(page, OCTOBER);
	await expect(pill(page, "My view")).toHaveCount(0);
});

// BR-F08-28, D-662: rename with its checks, and what a rename saves.
test("Rename checks the name, saves it, and another device shows it", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await startMyView(page);
	await button(page, "Rename").click();
	const rename = page.getByRole("dialog", { name: "Rename view" });
	const name = rename.getByRole("textbox", { name: "Name" });
	await expect(name).toHaveValue("My view");
	await name.fill("");
	await rename.getByRole("button", { name: "Save" }).click();
	await expect(rename.getByText("Enter a name for this view.")).toBeVisible();
	await name.fill("x".repeat(41));
	await rename.getByRole("button", { name: "Save" }).click();
	await expect(rename.getByText("Use 40 characters or fewer.")).toBeVisible();
	await name.fill("x".repeat(40));
	await name.fill("Weekly check");
	await rename.getByRole("button", { name: "Save" }).click();
	await expect(rename).toBeHidden();
	await expect(selectedPill(page)).toHaveText("Weekly check");
	await expect(editingBar(page)).toContainText("Editing “Weekly check”");
	await done(page).click();
	await expectWrites(writes, 1);
	expect(writes[0]!.body.views[0]!.name).toBe("Weekly check");

	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("Weekly check");
	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await expect(pill(other, "Weekly check")).toBeVisible();
	} finally {
		await context.close();
	}
});

// BR-F08-28: Delete confirms, shows Overview, and removes the view on every device.
test("Delete removes the view, shows Overview, and the view is gone after a reload and on another device", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	await customize(page).click();
	await button(page, "Delete").click();
	const confirm = page.getByRole("alertdialog", { name: "Delete “My view”?" });
	await expect(confirm).toContainText("This view is removed on every device.");
	await confirm.getByRole("button", { name: "Delete view" }).click();
	await expect(selectedPill(page)).toHaveText("Overview");
	await expect(pill(page, "My view")).toHaveCount(0);
	await expect(editingBar(page)).toHaveCount(0);
	await expectWrites(writes, 2);
	expect(writes[1]!.body.views[0]).toMatchObject({
		name: "My view",
		deleted: true,
	});
	expect(await storedViews(page)).toEqual([]);

	await open(page, OCTOBER);
	await expect(pills(page).getByRole("radio")).toHaveCount(1);
	const { context, other } = await openOnOtherDevice(browser, page);
	try {
		await expect(pills(other).getByRole("radio")).toHaveCount(1);
	} finally {
		await context.close();
	}
});

// BR-F08-25: Reset to default confirms, and the reset is saved.
test("Reset to default puts Overview's layout back and saves it", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await startMyView(page);
	await moveEarlier(page, "Budgets");
	await hideWidget(page, "Goals");
	await button(page, "Reset to default").click();
	const confirm = page.getByRole("alertdialog", {
		name: "Reset your dashboard to the default layout?",
	});
	await confirm.getByRole("button", { name: "Reset" }).click();
	await expect(notice(page, "Reset to the default layout.")).toBeVisible();
	expect(await widgetOrder(page)).toEqual(OVERVIEW_ORDER);
	await done(page).click();
	await expectWrites(writes, 1);
	const [mine] = await storedViews(page);
	expect(mine!.widgets.map((each) => each.id)).toEqual(OVERVIEW_ORDER);
	expect(mine!.widgets.every((each) => !each.hidden)).toBe(true);
});

// BR-F08-24: at least one widget stays; a hidden one comes back as a chip.
test("the last visible widget cannot be hidden, and a chip brings a widget back at the end", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	await startMyView(page);
	const titles = [
		"Recent Transactions",
		"Budgets",
		"Spending by category",
		"Income vs expenses",
		"Goals",
		"Coming up",
		"Investments",
	];
	for (const title of titles) await hideWidget(page, title);
	expect(await widgetOrder(page)).toEqual(["heatmap"]);
	await hideWidget(page, "Calendar heat map");
	await expect(
		notice(page, "Keep at least one widget on your dashboard."),
	).toBeVisible();
	expect(await widgetOrder(page)).toEqual(["heatmap"]);

	await addBack(page, "Goals");
	await expect(changes(page)).toHaveText("Goals added.");
	expect(await widgetOrder(page)).toEqual(["heatmap", "goals"]);
});

// BR-F08-25, D-663: five views of one's own at most.
test("five views of one's own is the limit: + New view rests with its reason, and deleting one lifts it", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	for (let count = 1; count <= 5; count++) {
		await newView(page).click();
		await done(page).click();
		await expect(pills(page).getByRole("radio")).toHaveCount(count + 1);
	}
	await expect(pill(page, "My view 5")).toBeVisible();
	await expect(newView(page)).toHaveAttribute("aria-disabled", "true");
	await expect(
		page.getByText("You can save up to 5 views of your own."),
	).toBeVisible();

	await expect
		.poll(() => writes.reduce((n, w) => n + w.body.views.length, 0))
		.toBe(5);
	expect(await storedViews(page)).toHaveLength(5);
	expect(writes.every((each) => each.status === 200)).toBe(true);

	await customize(page).click();
	await button(page, "Delete").click();
	await page
		.getByRole("alertdialog", { name: /^Delete “My view 5”\?/ })
		.getByRole("button", { name: "Delete view" })
		.click();
	await expect(
		page.getByText("You can save up to 5 views of your own."),
	).toHaveCount(0);
	await expect(newView(page)).not.toHaveAttribute("aria-disabled", "true");
});

// BR-F08-23, API-10: a sixth view sent to the server is refused for that view alone.
test("the server refuses a sixth view with the limit reason and still saves the others", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const view = (index: number) => ({
		id: randomUUIDv7(),
		name: `API view ${index}`,
		widgets: [{ id: "budgets", size: 6, hidden: false }],
		changedAt: new Date(Date.now() + index).toISOString(),
		deleted: false,
	});
	const put = (views: unknown[]) =>
		page.request.put("/api/layout", {
			data: { formatVersion: 1, views },
			headers: {
				"Idempotency-Key": randomUUIDv7(),
				origin: test.info().project.use.baseURL!,
			},
		});
	const first = await put([1, 2, 3, 4, 5].map(view));
	expect(first.status()).toBe(200);
	const sixth = view(6);
	const second = await put([sixth]);
	expect(second.status()).toBe(200);
	const { data } = (await second.json()) as {
		data: {
			views: { id: string }[];
			results: { id: string; applied: boolean; reason?: string }[];
		};
	};
	expect(data.results).toEqual([
		expect.objectContaining({ id: sixth.id, applied: false, reason: "limit" }),
	]);
	expect(data.views).toHaveLength(5);
	expect(data.views.some((each) => each.id === sixth.id)).toBe(false);
});
