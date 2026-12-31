import { randomUUIDv7 } from "node:crypto";

import type { Browser, Page } from "@playwright/test";

import { clientAddress, expect, test } from "./fixtures";
import { goalRow, userWithGoals, userWithNoGoals } from "./goals";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

// AC-P2-15 on the Goals page, logged in and with data.
test("/goals carries a CSP nonce on every script, and its bars, chart and Timeline break no rule", async ({
	page,
}) => {
	const { vacation } = await userWithGoals(page);
	const response = await page.request.get("/goals");
	const csp = response.headers()["content-security-policy"] ?? "";
	const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
	expect(nonce).toBeTruthy();
	const scripts = (await response.text()).match(/<script\b[^>]*>/gi) ?? [];
	expect(scripts.length).toBeGreaterThan(0);
	for (const tag of scripts) expect(tag).toContain(`nonce="${nonce}"`);
	// Never kept by a shared cache: it holds one user's money.
	expect(response.headers()["cache-control"]).toMatch(/private|no-store/);
	// The fixture fails the test on any violation these draw.
	await goalRow(page, vacation).click();
	await page
		.getByRole("radio", { name: "Timeline" })
		.locator("xpath=ancestor::label[1]")
		.click();
	await expect(page.getByText("Dots: at your pace")).toBeVisible();
});

/** Runs `run` with a second signed-up user, who has a profile and no Goal. */
async function asIntruder(browser: Browser, run: (intruder: Page) => Promise<void>) {
	const context = await browser.newContext({
		extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
		viewport: { width: 1440, height: 1000 },
		timezoneId: "Asia/Kolkata",
		locale: "en-IN",
	});
	try {
		const intruder = await context.newPage();
		await userWithNoGoals(intruder);
		await run(intruder);
	} finally {
		await context.close();
	}
}

// SEC-2: another user's Goals do not show.
test("another user sees none of a Goal, on the page, by its link or in the API", async ({
	page,
	browser,
}) => {
	const { vacation } = await userWithGoals(page);
	await asIntruder(browser, async (intruder) => {
		await expect(intruder.getByText("No Goals yet.")).toBeVisible();
		await intruder.goto(`/goals?open=${vacation.id}`);
		await expect(intruder.getByText("No Goals yet.")).toBeVisible();
		await expect(goalRow(intruder, vacation)).toHaveCount(0);
		const view = await intruder.request.get("/api/goals");
		const { data } = (await view.json()) as { data: { items: unknown[] } };
		expect(data.items).toEqual([]);
		await intruder.goto(`/transactions?goal=${vacation.id}`);
		await expect(intruder.getByText("₹6,000.00")).toHaveCount(0);
		await expect(intruder.getByText("Vacation")).toHaveCount(0);
	});
});

// SEC-2: nor can they change, empty, fund or delete it.
test("another user's change, take-out, contribution and delete are refused, and nothing changes", async ({
	page,
	browser,
}) => {
	const { vacation } = await userWithGoals(page);
	const origin = test.info().project.use.baseURL!;
	await asIntruder(browser, async (intruder) => {
		const headers = () => ({
			origin,
			"if-match": '"1"',
			"idempotency-key": randomUUIDv7(),
		});
		const now = new Date();
		now.setUTCSeconds(0, 0);
		const occurredAt = now.toISOString();
		const occurredOn = new Intl.DateTimeFormat("en-CA", {
			timeZone: "Asia/Kolkata",
		}).format(now);
		const money = {
			amountMinor: 100,
			currency: "INR",
			occurredAt,
			occurredOn,
			createdAt: occurredAt,
		};
		const path = `/api/goals/${vacation.id}`;
		const change = await intruder.request.patch(path, {
			data: { name: "Taken" },
			headers: headers(),
		});
		expect(change.status(), "change").toBe(404);
		const takeOut = await intruder.request.post(`${path}/take-out`, {
			data: {
				...money,
				withdrawalId: randomUUIDv7(),
				to: { kind: "unallocated" },
			},
			headers: headers(),
		});
		expect(takeOut.status(), "take-out").toBe(404);
		const remove = await intruder.request.delete(path, {
			data: { withTransactions: true, count: 2 },
			headers: headers(),
		});
		expect(remove.status(), "delete").toBe(404);
		const add = await intruder.request.post("/api/transactions", {
			data: {
				...money,
				id: randomUUIDv7(),
				type: "goal_contribution",
				goalId: vacation.id,
				category: null,
				payee: null,
				description: null,
				note: null,
			},
			headers: headers(),
		});
		expect(add.status(), "contribution").toBe(422);
	});
	await page.reload();
	await expect(goalRow(page, vacation)).toHaveAccessibleName(
		/^Vacation, ₹5,000\.00 of ₹30,000\.00/,
	);
});
