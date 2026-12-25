import { expect, type Browser, type Page } from "@playwright/test";

import { open } from "./data";
import { clientAddress } from "./fixtures";

/** Shared locators and helpers for the Dashboard's end-to-end tests (F08 section 6). */

/** The month the dashboard shows on golden, whose figures the spec states (AC-F08-26). */
export const OCTOBER = "/dashboard?month=2026-10";

export const pills = (page: Page) =>
	page.getByRole("radiogroup", { name: "Dashboard views" });

export const pill = (page: Page, name: RegExp | string) =>
	pills(page).getByRole("radio", { name, exact: typeof name === "string" });

/** The pill that is shown, filled. */
export const selectedPill = (page: Page) =>
	pills(page).locator('[role="radio"][aria-checked="true"]');

export const button = (page: Page, name: RegExp | string) =>
	page.getByRole("button", { name, exact: typeof name === "string" });

export const customize = (page: Page) => button(page, "Customize");
export const newView = (page: Page) => button(page, "New view");
export const done = (page: Page) => button(page, "Done");

/** Customize mode's bar, "Editing “My view”". */
export const editingBar = (page: Page) =>
	page.getByRole("region", { name: /^Editing/ });

/** A widget's box, by its title. */
export const widget = (page: Page, title: string) =>
	page.getByRole("region", { name: title, exact: true });

/** A widget's box by its registry id (`recent`, `budgets`, `categories`, `incomeExpenses`,
 * `goals`, `upcoming`, `investments`, `heatmap`). */
export const box = (page: Page, id: string) => page.locator(`[data-widget="${id}"]`);

/** The ids of the widgets drawn, in the order the page draws them. */
export const widgetOrder = (page: Page): Promise<string[]> =>
	page
		.locator("[data-widget]")
		.evaluateAll((boxes) => boxes.map((each) => each.dataset["widget"]!));

/** A widget's toolbar in Customize mode, "Budgets layout". */
export const toolbar = (page: Page, title: string) =>
	page.getByRole("toolbar", { name: `${title} layout` });

/** The live region that announces every change of Customize mode. */
export const changes = (page: Page) =>
	page.getByRole("status", { name: "Dashboard changes" });

/** The month control's own button, "October 2026" or "December 2026 · to date". */
export const monthControl = (page: Page) =>
	page
		.getByRole("button", {
			name: /^(January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d/,
		})
		.first();

/** The day strip's bars, the group "Daily spending". */
export const strip = (page: Page) =>
	page.getByRole("group", { name: "Daily spending" });

/** A day's bar, "12 Oct: ₹1,499.00". */
export const day = (page: Page, name: RegExp | string) =>
	strip(page).getByRole("button", { name });

/** The day popover's dialog, named like "Mon, 12 Oct". */
export const dayPopover = (page: Page, name: RegExp | string) =>
	page.getByRole("dialog", { name });

/** A confirmation by its name. */
export const confirm = (page: Page, name: string) =>
	page.getByRole("alertdialog", { name });

/** The toasts (Sonner), by text. */
export const notice = (page: Page, text: RegExp | string) =>
	page.getByText(text).first();

/** One `PUT /api/layout` the page sent, with what the server answered. */
export type LayoutWrite = {
	key: string | undefined;
	body: {
		formatVersion: number;
		views: {
			id: string;
			name: string;
			widgets: { id: string; size: number; hidden: boolean }[];
			changedAt: string;
			deleted: boolean;
		}[];
	};
	status: number;
};

/** Every `PUT /api/layout` the page sends from now on, in order. A write is listed once the
 * server has answered. */
export function layoutWrites(page: Page): LayoutWrite[] {
	const seen: LayoutWrite[] = [];
	page.on("response", (response) => {
		const request = response.request();
		if (
			request.method() === "PUT"
			&& new URL(request.url()).pathname === "/api/layout"
		) {
			seen.push({
				key: request.headers()["idempotency-key"],
				body: request.postDataJSON() as LayoutWrite["body"],
				status: response.status(),
			});
		}
	});
	return seen;
}

/** Every `PUT /api/layout` request, counted when it is sent, before any answer. */
export function layoutRequests(page: Page): string[] {
	const seen: string[] = [];
	page.on("request", (request) => {
		if (
			request.method() === "PUT"
			&& new URL(request.url()).pathname === "/api/layout"
		) {
			seen.push(request.headers()["idempotency-key"] ?? "");
		}
	});
	return seen;
}

/** The views the server holds for the page's user, as `GET /api/layout` answers them. */
export async function storedViews(page: Page) {
	const response = await page.request.get("/api/layout");
	expect(response.status()).toBe(200);
	const { data } = (await response.json()) as {
		data: {
			views: {
				id: string;
				name: string;
				widgets: { id: string; size: number; hidden: boolean }[];
				changedAt: string;
			}[];
		};
	};
	return data.views;
}

/** The window of a desktop device. */
const DESKTOP = { width: 1440, height: 1000 };

/** Another device of the same user: a context holding the page's session and no cookie of the
 * device (the view cookie, the wide cookie). */
export async function secondDevice(
	browser: Browser,
	page: Page,
	viewport = DESKTOP,
) {
	const context = await browser.newContext({
		storageState: await page.context().storageState(),
		extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
		timezoneId: "Asia/Kolkata",
		locale: "en-IN",
		viewport,
	});
	// Only the session travels: the cookies of this device's choices stay behind.
	await context.clearCookies({ name: /^daybook_/ });
	return context;
}

/** Opens `path` on another device and returns its page. */
export async function openOnOtherDevice(
	browser: Browser,
	page: Page,
	path = OCTOBER,
	viewport?: { width: number; height: number },
) {
	const context = await secondDevice(browser, page, viewport);
	const other = await context.newPage();
	await open(other, path);
	return { context, other };
}

/** Starts "My view" from Overview: + New view, which selects it and opens Customize. */
export async function startMyView(page: Page) {
	await newView(page).click();
	await expect(editingBar(page)).toContainText("Editing “My view”");
}

/** Waits until a `PUT /api/layout` has been answered, `count` in all. */
export async function expectWrites(writes: readonly LayoutWrite[], count: number) {
	await expect.poll(() => writes.length, { timeout: 15_000 }).toBe(count);
}

/** Lets the page's clock run `ms` ahead, past the save's one-second wait and whatever follows
 * it, then waits for the network to go quiet: a send that was due has been made and answered
 * when this returns, so the caller can count them without sitting through the wait. The clock
 * must be installed before the edit (`page.clock.install()` or `setFixedTime`), or the wait is
 * not on it. */
export async function settleSaves(page: Page, ms: number) {
	await page.clock.runFor(ms);
	await page.waitForLoadState("networkidle");
}

/** Waits until every transition and animation on the page that ends has finished: a move or a
 * resize slides for 260 ms (BR-F08-25). One that was cancelled by the next counts as finished. */
export async function motionDone(page: Page) {
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((animation) =>
					Number.isFinite(animation.effect?.getComputedTiming().endTime),
				)
				.map((animation) => animation.finished.catch(() => undefined)),
		),
	);
}

/** The buttons of a widget's toolbar in Customize mode (BR-F08-25). */
export const hideWidget = (page: Page, title: string) =>
	toolbar(page, title)
		.getByRole("button", { name: `Hide ${title}` })
		.click();
export const moveEarlier = (page: Page, title: string) =>
	toolbar(page, title)
		.getByRole("button", { name: `Move ${title} earlier` })
		.click();
export const moveLater = (page: Page, title: string) =>
	toolbar(page, title)
		.getByRole("button", { name: `Move ${title} later` })
		.click();
export const sizeWidget = (
	page: Page,
	title: string,
	size: "⅓" | "½" | "⅔" | "Full",
) =>
	toolbar(page, title)
		.getByRole("button", { name: `${title} size ${size}` })
		.click();
/** A hidden widget's chip, "+ Goals", which shows it again. */
export const addBack = (page: Page, title: string) =>
	page.getByRole("button", { name: `+ ${title}`, exact: true }).click();

/** The default order of Overview (F08 section 3). */
export const OVERVIEW_ORDER = [
	"recent",
	"budgets",
	"categories",
	"incomeExpenses",
	"goals",
	"upcoming",
	"investments",
	"heatmap",
];

/** Makes "My view" and leaves Customize with Done: the view stored as it is on Overview. */
export async function makeView(page: Page) {
	await startMyView(page);
	await done(page).click();
	await expect(editingBar(page)).toHaveCount(0);
}
