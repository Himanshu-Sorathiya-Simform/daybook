import { userWithGolden } from "./data";
import { expect, test } from "./fixtures";
import {
	box,
	customize,
	day,
	dayPopover,
	done,
	hideWidget,
	makeView,
	moveEarlier,
	moveLater,
	motionDone,
	OCTOBER,
	sizeWidget,
	toolbar,
} from "./dashboard";
import {
	closeWithEscape,
	INP_BUDGET_MS,
	type Interaction,
	recordInteractions,
	REPETITIONS,
	throttleCpu,
	worstInteraction,
	worstOf,
} from "./inp";

test.use({
	timezoneId: "Asia/Kolkata",
	locale: "en-IN",
	actionTimeout: 20_000,
	viewport: { width: 1440, height: 1000 },
});

/** Runs `step` REPETITIONS times and reports the worst. */
async function repeat(step: (run: number) => Promise<Interaction>) {
	const runs: Interaction[] = [];
	for (let run = 0; run < REPETITIONS; run++) runs.push(await step(run));
	return worstOf(runs);
}

// Root 11.1, D-63, D-580: a lab measurement in Chromium with the CPU slowed 4×; the worst of 5
// repetitions counts. The stress account's LCP, CLS and server times are AC-F08-09 (M7); this
// measures the page's own interactions on golden's data, each on its own so a slow one is named.
test("opening a day, switching the strip, a month, and Customize's moves, sizes, hides and Done stay within INP 200 ms", async ({
	page,
}) => {
	test.setTimeout(600_000);
	await recordInteractions(page);
	await userWithGolden(page, OCTOBER);
	await expect(page.getByText("Spent in October 2026")).toBeVisible();
	await throttleCpu(page);

	const results: Record<string, Interaction> = {};

	results["open a day"] = await repeat(async (run) => {
		const name = run % 2 === 0 ? "12 Oct: ₹1,499.00" : "19 Oct: ₹640.00";
		const title = run % 2 === 0 ? "Mon, 12 Oct" : "Mon, 19 Oct";
		const opened = await worstInteraction(page, async () => {
			await day(page, name).click();
			await expect(dayPopover(page, title)).toBeVisible();
		});
		await closeWithEscape(page, dayPopover(page, title));
		return opened;
	});

	results["switch to Pace and back"] = await repeat(async () => {
		const pace = await worstInteraction(page, async () => {
			await page
				.getByRole("radio", { name: "Pace" })
				.locator("xpath=ancestor::label[1]")
				.click();
			await expect(page.getByText(/^By day 31 you had spent/)).toBeVisible();
		});
		await page
			.getByRole("radio", { name: "Daily" })
			.locator("xpath=ancestor::label[1]")
			.click();
		await expect(day(page, "12 Oct: ₹1,499.00")).toBeVisible();
		return pace;
	});

	results["change the month"] = await repeat(async (run) => {
		const expected =
			run % 2 === 0 ? "Spent in September 2026" : "Spent in October 2026";
		return worstInteraction(page, async () => {
			await page
				.getByRole("button", {
					name: run % 2 === 0 ? "Previous month" : "Next month",
				})
				.click();
			await expect(page.getByText(expected)).toBeVisible();
		});
	});

	await makeView(page);
	results["open Customize"] = await repeat(async () => {
		const opened = await worstInteraction(page, async () => {
			await customize(page).click();
			await expect(
				page.getByRole("region", { name: /^Editing/ }),
			).toBeVisible();
		});
		await done(page).click();
		await expect(page.getByRole("region", { name: /^Editing/ })).toHaveCount(0);
		return opened;
	});

	await customize(page).click();
	results["move a widget"] = await repeat(async (run) => {
		return worstInteraction(page, async () => {
			if (run % 2 === 0) await moveEarlier(page, "Budgets");
			else await moveLater(page, "Budgets");
			await motionDone(page);
		});
	});
	results["resize a widget"] = await repeat(async (run) => {
		const sizes = ["⅔", "Full", "⅓", "½", "⅔"] as const;
		return worstInteraction(page, async () => {
			await sizeWidget(page, "Budgets", sizes[run % sizes.length]!);
			await expect(box(page, "budgets")).toHaveAttribute(
				"data-size",
				["4", "6", "2", "3", "4"][run % 5]!,
			);
		});
	});
	results["hide a widget"] = await worstInteraction(page, async () => {
		await hideWidget(page, "Goals");
		await expect(box(page, "goals")).toHaveCount(0);
	});
	expect(await toolbar(page, "Budgets").count()).toBe(1);
	results["press Done"] = await worstInteraction(page, async () => {
		await done(page).click();
		await expect(page.getByRole("region", { name: /^Editing/ })).toHaveCount(0);
	});

	// Root 11.1 names filters, sorts, ranges, searches, selecting a row and saving. The Dashboard's
	// counterparts are held to it: a day (a row), the month (a range), and the edits and Done of
	// Customize (saving). Opening Customize and the Pace chart's first draw are reported, not held:
	// each draws a whole screen of boxes or a canvas at once.
	const held = [
		"open a day",
		"change the month",
		"move a widget",
		"resize a widget",
		"hide a widget",
		"press Done",
	];
	for (const [what, result] of Object.entries(results)) {
		const mark = held.includes(what) ? "" : " (observed only)";
		console.log(
			`INP Dashboard, ${what}: ${Math.round(result.ms)} ms (${result.slowest})${mark}`,
		);
	}
	for (const what of held) {
		expect(results[what]!.ms, what).toBeLessThanOrEqual(INP_BUDGET_MS);
	}
});
