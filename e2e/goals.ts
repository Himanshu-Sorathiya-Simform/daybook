import {
	type BrowserContext,
	expect,
	type Locator,
	type Page,
} from "@playwright/test";

import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalRecord } from "@/lib/goals/model";
import { uuidV7 } from "@/lib/ids";
import { shiftDays, shiftMonths, todayIn } from "@/lib/time";
import { insertGoals, insertProfile, insertTransactions } from "../seed/load-golden";
import { loadStress } from "../seed/load-stress";
import type { Account } from "./accounts";
import { open, signUpByApi } from "./data";
import { withDatabase } from "./db";

/** Shared data and locators for the Goals page's end-to-end tests (F06 section 6). */

const TIMEZONE = "Asia/Kolkata";

/** The profile's today on the real clock. */
export const today = () => todayIn(TIMEZONE, new Date());

/** The profile's formats, golden's, for words the tests work out with the page's own code. */
export const formats = (): GoalFormats => ({
	currency: "INR",
	numberLocale: "en-IN",
	dateLocale: "en-IN",
	today: today(),
	timezone: TIMEZONE,
});

type Row = Parameters<typeof insertTransactions>[2][number];

/** A Goal the tests load, started 60 days ago. */
function goal(
	fields: Pick<GoalRecord, "name" | "targetMinor" | "icon" | "color">
		& Partial<GoalRecord>,
): GoalRecord {
	const createdAt = `${shiftDays(today(), -60)}T06:30:00.000Z`;
	return {
		id: uuidV7(),
		targetDate: null,
		state: "active",
		completedAt: null,
		completedMinor: null,
		archivedAt: null,
		keepEditable: false,
		demo: false,
		version: 1,
		createdAt,
		updatedAt: createdAt,
		...fields,
	};
}

/** A Transaction the tests load, at noon in India `daysAgo` days back. */
function row(
	type: Row["type"],
	amountMinor: number,
	daysAgo: number,
	fields: Partial<Row> = {},
): Row {
	const occurredOn = shiftDays(today(), -daysAgo);
	const occurredAt = `${occurredOn}T06:30:00.000Z`;
	return {
		id: uuidV7(),
		type,
		amountMinor,
		occurredAt,
		occurredOn,
		category: null,
		goalId: null,
		payee: null,
		description: null,
		note: null,
		source: "manual",
		demo: false,
		version: 1,
		createdAt: occurredAt,
		updatedAt: occurredAt,
		...fields,
	};
}

/** What `userWithGoals` made. */
export type Data = {
	account: Account;
	/** ₹5,000.00 of ₹30,000.00 with a date 5 months ahead; 2 Transactions. */
	vacation: GoalRecord;
	/** ₹10,000.00 of ₹1,00,000.00 with no date; 1 Transaction. */
	fund: GoalRecord;
	/** Nothing yet of ₹80,000.00; only with `full`. */
	laptop: GoalRecord;
	/** Reached its ₹8,000.00; only with `reached`. */
	phone: GoalRecord;
	/** Completed 10 days ago, with its ₹2,000.00 still in it. */
	bike: GoalRecord;
};

type Options = {
	path?: string;
	/** A third active Goal, which is as many as Free has. */
	full?: boolean;
	/** A third active Goal that reached its target. */
	reached?: boolean;
	/** A fourth and fifth active Goal, as after Premium ends: two are locked. */
	lapsed?: boolean;
};

/**
 * A new user with golden's profile, ₹2,00,000.00 of income and the Goals of `Data`, on `/goals`
 * at `path`. The rows go straight into the database, since they lie outside the API's 10-day
 * window, and are dated from the day the test runs. Without `reached`, ₹17,000.00 is in Goals and
 * ₹1,83,000.00 is unallocated.
 */
export async function userWithGoals(
	page: Page,
	{ path = "/goals", full = false, reached = false, lapsed = false }: Options = {},
): Promise<Data> {
	const { account, userId } = await signUpByApi(page);
	const vacation = goal({
		name: "Vacation",
		targetMinor: 3000000,
		targetDate: shiftMonths(today(), 5),
		icon: "plane",
		color: "teal",
	});
	const fund = goal({
		name: "Emergency fund",
		targetMinor: 10000000,
		icon: "shield",
		color: "blue",
	});
	const laptop = goal({
		name: "New laptop",
		targetMinor: 8000000,
		icon: "laptop",
		color: "purple",
	});
	const phone = goal({
		name: "New phone",
		targetMinor: 800000,
		icon: "smartphone",
		color: "pink",
	});
	const bike = goal({
		name: "Road bike",
		targetMinor: 200000,
		icon: "bike",
		color: "orange",
		state: "completed",
		completedAt: `${shiftDays(today(), -10)}T06:30:00.000Z`,
		completedMinor: 200000,
	});
	const extra = [
		...(full || lapsed ? [laptop] : []),
		...(reached || lapsed ? [phone] : []),
		...(lapsed ?
			[
				goal({
					name: "Camera",
					targetMinor: 5000000,
					icon: "camera",
					color: "amber",
				}),
			]
		:	[]),
	];
	const rows = [
		row("income", 20000000, 50, { payee: "Acme Corp", category: "salary" }),
		row("goal_contribution", 600000, 40, { goalId: vacation.id }),
		row("goal_withdrawal", 100000, 20, { goalId: vacation.id }),
		row("goal_contribution", 1000000, 35, { goalId: fund.id }),
		row("goal_contribution", 200000, 30, { goalId: bike.id }),
		...(extra.includes(phone) ?
			[row("goal_contribution", 800000, 25, { goalId: phone.id })]
		:	[]),
	];
	await withDatabase("DATABASE_URL_SYSTEM", async (client) => {
		await insertProfile(client, userId, { today: today() });
		await insertGoals(client, userId, [vacation, fund, ...extra, bike]);
		await insertTransactions(client, userId, rows);
	});
	await open(page, path);
	return { account, vacation, fund, laptop, phone, bike };
}

/** A new user with 1,000 Transactions and three Goals, one of them with 300 rows of its own over
 * a year, for the page's measurements (AC-F06-14). */
export async function userWithStressGoals(
	page: Page,
): Promise<{ vacation: GoalRecord; fund: GoalRecord }> {
	const { userId } = await signUpByApi(page);
	const since = `${shiftDays(today(), -365)}T06:30:00.000Z`;
	const started = { createdAt: since, updatedAt: since };
	const vacation = goal({
		name: "Vacation",
		targetMinor: 90000000,
		targetDate: shiftMonths(today(), 18),
		icon: "plane",
		color: "teal",
		...started,
	});
	const fund = goal({
		name: "Emergency fund",
		targetMinor: 50000000,
		icon: "shield",
		color: "blue",
		...started,
	});
	const car = goal({
		name: "Car",
		targetMinor: 70000000,
		icon: "car",
		color: "orange",
		...started,
	});
	await withDatabase("DATABASE_URL_SYSTEM", async (client) => {
		await loadStress(client, userId, { today: today() });
		await insertGoals(client, userId, [vacation, fund, car]);
		await insertTransactions(client, userId, [
			...Array.from({ length: 300 }, (_, n) =>
				row("goal_contribution", 100000 + n, 1 + n, { goalId: vacation.id }),
			),
			...[fund, car].flatMap(({ id }) =>
				Array.from({ length: 12 }, (_, n) =>
					row("goal_contribution", 500000, 1 + n * 28, { goalId: id }),
				),
			),
		]);
	});
	await open(page, "/goals");
	return { vacation, fund };
}

/** A new user with golden's profile and no Goal, on `/goals`. */
export async function userWithNoGoals(page: Page): Promise<void> {
	const { userId } = await signUpByApi(page);
	await withDatabase("DATABASE_URL_SYSTEM", (client) =>
		insertProfile(client, userId, { today: today() }),
	);
	await open(page, "/goals");
}

/** A Goal's row, in the List or on the Timeline. */
export const goalRow = (page: Page, { id }: Pick<GoalRecord, "id">): Locator =>
	page.locator(`[role="row"][data-key="${id}"]`);

/** A row by the Goal's name, for one the test made in the page. */
export const namedRow = (page: Page, name: string) =>
	page.getByRole("row", { name: new RegExp(`^${name}`) });

/** The docked panel (BR-F06-23). */
export const panel = (page: Page) =>
	page.getByRole("complementary", { name: "Goal" });

/** The drawer below 1180 px, which carries the same name. */
export const drawer = (page: Page) =>
	page.getByRole("dialog", { name: "Goal", exact: true });

/** A dialog by its title. */
export const dialog = (page: Page, name: string | RegExp) =>
	page.getByRole("dialog", { name });

/** The delete question. */
export const deleteQuestion = (page: Page, name: string) =>
	page.getByRole("alertdialog", { name: `Delete ${name}?` });

/** "Free includes 3 active Goals" (BR-F06-30). */
export const limitPopover = (page: Page) =>
	page.getByRole("dialog", { name: "Free includes 3 active Goals" });

/** The conflict view (BR-F06-29). */
export const conflictView = (page: Page) =>
	page.getByRole("dialog", { name: "This Goal changed on another device" });

/** The inline notice that reads `text` (BR-F06-31). */
export const notice = (page: Page, text: string | RegExp) =>
	page.getByRole("status").filter({ hasText: text });

/** A notice's Undo. */
export const undo = (page: Page, text: string | RegExp) =>
	notice(page, text).getByRole("button", { name: "Undo", exact: true });

/** The header's New Goal, an icon alone below 768 px. */
export const newGoal = (page: Page) =>
	page.getByRole("button", { name: "New Goal" });

/** Presses a radio by its label: React Aria draws its own control over the hidden input. */
export const chooseRadio = (scope: Locator | Page, name: string | RegExp) =>
	scope.getByRole("radio", { name }).locator("xpath=ancestor::label[1]").click();

/** Selects a row unless it is selected already: a second press clears it. */
export async function selectGoal(page: Page, made: GoalRecord): Promise<void> {
	const target = goalRow(page, made);
	if ((await target.getAttribute("aria-selected")) !== "true")
		await target.click();
	await expect(target).toHaveAttribute("aria-selected", "true");
}

/** Fills an open New Goal form: a name, a target and no date. */
export async function fillGoal(
	form: Locator,
	{ name, target }: { name: string; target: string },
): Promise<void> {
	await form.getByRole("textbox", { name: "What are you saving for?" }).fill(name);
	await form.getByRole("textbox", { name: "Target" }).fill(target);
	await chooseRadio(form, "No plan");
}

/** Renames `made` in `page`, as another device does to make this one stale. */
export async function renameIn(
	page: Page,
	made: GoalRecord,
	name: string,
): Promise<void> {
	await selectGoal(page, made);
	await page.keyboard.press("e");
	const edit = dialog(page, `Edit ${made.name}`);
	await edit.getByRole("textbox", { name: "Name" }).fill(name);
	await edit.getByRole("button", { name: "Save changes" }).click();
	await expect(edit).toBeHidden();
}

/** A second window of the same user, as another device would be, at a desktop's width. */
export async function secondWindow(
	context: BrowserContext,
	path = "/goals",
): Promise<Page> {
	const other = await context.newPage();
	await other.setViewportSize({ width: 1440, height: 1000 });
	await open(other, path);
	return other;
}

/** Whether the page scrolls sideways, which a phone layout must never do. */
export const scrollsSideways = (page: Page) =>
	page.evaluate(
		() =>
			document.documentElement.scrollWidth
			> document.documentElement.clientWidth,
	);
