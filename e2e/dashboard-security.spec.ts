import { randomUUIDv7 } from "node:crypto";

import type { Browser, Page } from "@playwright/test";

import { insertProfile } from "../seed/load-golden";
import { open, signUpByApi, userWithGolden } from "./data";
import { withDatabase } from "./db";
import { clientAddress, expect, test } from "./fixtures";
import {
	makeView,
	OCTOBER,
	pill,
	selectedPill,
	storedViews,
	expectWrites,
	layoutWrites,
} from "./dashboard";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	viewport: { width: 1440, height: 1000 },
});

/** The nonce in a response's CSP. */
function nonceOf(csp: string | undefined): string {
	const match = /'nonce-([^']+)'/.exec(csp ?? "");
	if (!match) throw new Error(`No nonce in the CSP: ${csp}`);
	return match[1]!;
}

// AC-P2-15 on the Dashboard, logged in and with data.
test("/dashboard carries a CSP nonce on every script, and runs with no violation", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const response = await page.request.get(OCTOBER);
	const nonce = nonceOf(response.headers()["content-security-policy"]);
	const scripts = (await response.text()).match(/<script\b[^>]*>/gi) ?? [];
	expect(scripts.length).toBeGreaterThan(0);
	for (const tag of scripts) expect(tag).toContain(`nonce="${nonce}"`);
	// Customize and the charts ran under the fixture, which fails on any console violation.
	await makeView(page);
	await page
		.getByRole("radio", { name: "Pace" })
		.locator("xpath=ancestor::label[1]")
		.click();
	await expect(page.getByText(/^By day 31 you had spent/)).toBeVisible();
});

/** Runs `run` with a second, signed-up user who has a profile and no data, or, with `golden`,
 * golden's data, so the page shows pills of its own. */
async function asIntruder(
	browser: Browser,
	run: (intruder: Page) => Promise<void>,
	{ golden = false }: { golden?: boolean } = {},
) {
	const context = await browser.newContext({
		extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
		viewport: { width: 1440, height: 1000 },
		timezoneId: "Asia/Kolkata",
		locale: "en-IN",
	});
	try {
		const intruder = await context.newPage();
		if (golden) {
			await userWithGolden(intruder, "/transactions");
		} else {
			const { userId } = await signUpByApi(intruder);
			await withDatabase("DATABASE_URL_SYSTEM", (client) =>
				insertProfile(client, userId),
			);
		}
		await run(intruder);
	} finally {
		await context.close();
	}
}

const originOf = () => test.info().project.use.baseURL!;

// SEC-2: another user's figures and views do not show.
test("another user sees none of a user's figures or views, on the page or in the API", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	const mine = await storedViews(page);
	expect(mine).toHaveLength(1);

	await asIntruder(browser, async (intruder) => {
		await open(intruder, OCTOBER);
		// An empty account: the welcome panel, no figure of the owner's, one pill.
		await expect(intruder.getByText("Welcome to Daybook")).toBeVisible();
		await expect(intruder.getByText("₹31,168.00")).toHaveCount(0);
		await expect(intruder.getByText("BigBasket")).toHaveCount(0);
		// An empty account has no pills, and the owner's view is nowhere on the page.
		await expect(intruder.getByText("My view")).toHaveCount(0);

		const dashboard = await intruder.request.get("/api/dashboard?month=2026-10");
		expect(dashboard.status()).toBe(200);
		const body = await dashboard.text();
		expect(body).not.toContain("BigBasket");
		expect(body).not.toContain("3116800");
		expect(await storedViews(intruder)).toEqual([]);
	});
});

// BR-F08-27, SEC-2: a cookie naming another user's view shows Overview and is overwritten.
test("a view cookie that names another user's view shows Overview and is replaced", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	const [mine] = await storedViews(page);

	await asIntruder(
		browser,
		async (intruder) => {
			await intruder.context().addCookies([
				{
					name: "daybook_view_dashboard",
					value: mine!.id,
					url: originOf(),
				},
			]);
			await open(intruder, OCTOBER);
			await expect(selectedPill(intruder)).toHaveText("Overview");
			await expect(pill(intruder, "My view")).toHaveCount(0);
			await expect
				.poll(
					async () =>
						(await intruder.context().cookies()).find(
							(each) => each.name === "daybook_view_dashboard",
						)?.value,
				)
				.not.toBe(mine!.id);
		},
		{ golden: true },
	);
});

// SEC-2, BR-F08-23: another user's view id is refused and their view is untouched.
test("another user cannot write over a view by its id: 409 and the owner's view stays", async ({
	page,
	browser,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	const [mine] = await storedViews(page);

	await asIntruder(browser, async (intruder) => {
		const attempt = await intruder.request.put("/api/layout", {
			data: {
				formatVersion: 1,
				views: [
					{
						id: mine!.id,
						name: "Taken over",
						widgets: [{ id: "budgets", size: 6, hidden: false }],
						changedAt: new Date(Date.now() + 60_000).toISOString(),
						deleted: false,
					},
				],
			},
			headers: { "Idempotency-Key": randomUUIDv7(), origin: originOf() },
		});
		expect(attempt.status()).toBe(409);
		expect(await storedViews(intruder)).toEqual([]);

		const deletion = await intruder.request.put("/api/layout", {
			data: {
				formatVersion: 1,
				views: [
					{
						id: mine!.id,
						name: "My view",
						widgets: [],
						changedAt: new Date(Date.now() + 60_000).toISOString(),
						deleted: true,
					},
				],
			},
			headers: { "Idempotency-Key": randomUUIDv7(), origin: originOf() },
		});
		expect(deletion.status()).toBe(409);
	});
	const after = await storedViews(page);
	expect(after).toEqual(mine ? [mine] : []);
	await open(page, OCTOBER);
	await expect(selectedPill(page)).toHaveText("My view");
});

// SEC-1, API-4: no session means no data and no write.
test("without a session the dashboard and the layout answer 401, and the page sends the user to sign in", async ({
	browser,
}) => {
	const context = await browser.newContext({
		extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
	});
	try {
		const read = await context.request.get("/api/dashboard?month=2026-10");
		expect(read.status()).toBe(401);
		const layout = await context.request.get("/api/layout");
		expect(layout.status()).toBe(401);
		const write = await context.request.put("/api/layout", {
			data: { formatVersion: 1, views: [] },
			headers: { "Idempotency-Key": randomUUIDv7(), origin: originOf() },
		});
		expect(write.status()).toBe(401);

		const page = await context.newPage();
		await page.goto("/dashboard");
		await expect(page).toHaveURL(/\/log-?in|\/sign-?in/);
	} finally {
		await context.close();
	}
});

// BR-P2-16, API-3: a write needs its key, and a bad body is refused before anything is stored.
test("a layout write without an Idempotency-Key is 400, and a body that breaks a rule is 422 and stores nothing", async ({
	page,
}) => {
	await userWithGolden(page, OCTOBER);
	const headers = () => ({
		"Idempotency-Key": randomUUIDv7(),
		origin: originOf(),
	});
	const good = {
		id: randomUUIDv7(),
		name: "Rule check",
		widgets: [{ id: "budgets", size: 6, hidden: false }],
		changedAt: new Date().toISOString(),
		deleted: false,
	};
	const missing = await page.request.put("/api/layout", {
		data: { formatVersion: 1, views: [good] },
		headers: { origin: originOf() },
	});
	expect(missing.status()).toBe(400);

	const bodies: Record<string, unknown> = {
		"no views": { formatVersion: 1, views: [] },
		"eleven views": {
			formatVersion: 1,
			views: Array.from({ length: 11 }, () => ({
				...good,
				id: randomUUIDv7(),
			})),
		},
		"a view twice": { formatVersion: 1, views: [good, good] },
		"a name of 0 characters": {
			formatVersion: 1,
			views: [{ ...good, name: "" }],
		},
		"a name of 41 characters": {
			formatVersion: 1,
			views: [{ ...good, name: "x".repeat(41) }],
		},
		"an id that is not a UUID": {
			formatVersion: 1,
			views: [{ ...good, id: "nope" }],
		},
		"a time that is not a time": {
			formatVersion: 1,
			views: [{ ...good, changedAt: "yesterday" }],
		},
		"deleted that is not true or false": {
			formatVersion: 1,
			views: [{ ...good, deleted: "yes" }],
		},
		"a format that is not a number": { formatVersion: "one", views: [good] },
	};
	for (const [what, data] of Object.entries(bodies)) {
		const refused = await page.request.put("/api/layout", {
			data,
			headers: headers(),
		});
		expect(refused.status(), what).toBe(422);
	}
	expect(await storedViews(page)).toEqual([]);
});

// BR-F08-27, D-670: a cookie the user edited is only input; the page shows Overview and runs.
test("a hand-edited view cookie of any shape shows Overview and breaks nothing", async ({
	page,
}) => {
	test.slow();
	await userWithGolden(page, OCTOBER);
	const writes = layoutWrites(page);
	await makeView(page);
	await expectWrites(writes, 1);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	let dialogs = 0;
	page.on("dialog", (dialog) => {
		dialogs += 1;
		void dialog.dismiss();
	});

	for (const value of [
		"<script>alert(1)</script>",
		"x".repeat(3000),
		"OVERVIEW",
		"0192f0c4-7a1e-7c3b-9d2a-00000000000",
		"%00",
	]) {
		await page
			.context()
			.addCookies([
				{ name: "daybook_view_dashboard", value, url: originOf() },
			]);
		await open(page, OCTOBER);
		await expect(selectedPill(page), value.slice(0, 20)).toHaveText("Overview");
		await expect(pill(page, "My view")).toBeVisible();
		await expect(page.getByText("Spent in October 2026")).toBeVisible();
	}
	expect(errors).toEqual([]);
	expect(dialogs).toBe(0);
});
