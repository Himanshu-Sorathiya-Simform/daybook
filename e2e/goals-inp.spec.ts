import { expect, test } from "./fixtures";
import {
	chooseRadio,
	dialog,
	goalRow,
	notice,
	panel,
	userWithStressGoals,
} from "./goals";
import {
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

/** Runs `step` REPETITIONS times and gives the worst. */
async function repeat(step: (run: number) => Promise<Interaction>) {
	const runs: Interaction[] = [];
	for (let run = 0; run < REPETITIONS; run++) runs.push(await step(run));
	return worstOf(runs);
}

// AC-F06-14, D-580: a lab measurement, in Chromium with the CPU slowed 4×; the worst of 5
// repetitions counts. The selected Goal has 300 Transactions of its own.
test("saving a Goal, Add money, selecting a row and switching the view each stay within INP 200 ms on the stress account", async ({
	page,
}) => {
	test.setTimeout(600_000);
	await recordInteractions(page);
	const { vacation, fund } = await userWithStressGoals(page);
	await throttleCpu(page);
	const results: Record<string, Interaction> = {};

	results["select a row"] = await repeat(async () => {
		const selected = await worstInteraction(page, async () => {
			await goalRow(page, vacation).click();
			await expect(panel(page)).toContainText("See 300 Transactions");
		});
		await page.keyboard.press("Escape");
		await expect(goalRow(page, vacation)).toHaveAttribute(
			"aria-selected",
			"false",
		);
		return selected;
	});

	results["switch the view"] = await repeat(async () => {
		const toTimeline = await worstInteraction(page, async () => {
			await chooseRadio(page, "Timeline");
			await expect(page.getByText("Dots: at your pace")).toBeVisible();
		});
		const toList = await worstInteraction(page, async () => {
			await chooseRadio(page, "List");
			await expect(page.getByText("Dots: at your pace")).toBeHidden();
		});
		return worstOf([toTimeline, toList]);
	});

	results["save a Goal"] = await repeat(async (run) => {
		await goalRow(page, fund).click();
		await page.keyboard.press("e");
		const edit = dialog(page, "Edit Emergency fund");
		await edit.getByRole("textbox", { name: "Target" }).fill(`${600_000 + run}`);
		const saved = await worstInteraction(page, async () => {
			await edit.getByRole("button", { name: "Save changes" }).click();
			await expect(edit).toBeHidden();
			await expect(notice(page, "Emergency fund saved.")).toBeVisible();
		});
		await page.keyboard.press("Escape");
		return saved;
	});

	results["add money"] = await repeat(async (run) => {
		await goalRow(page, vacation).click();
		await page.keyboard.press("a");
		const add = dialog(page, "Add money to Vacation");
		await add.getByRole("textbox", { name: "Amount" }).fill(`${100 + run}`);
		const saved = await worstInteraction(page, async () => {
			await add.getByRole("button", { name: `Add ₹${100 + run}.00` }).click();
			await expect(add).toBeHidden();
			await expect(
				notice(page, `Added ₹${100 + run}.00 to Vacation.`),
			).toBeVisible();
		});
		await page.keyboard.press("Escape");
		return saved;
	});

	for (const [what, result] of Object.entries(results))
		console.log(
			`INP Goals, ${what}: ${Math.round(result.ms)} ms (${result.slowest})`,
		);
	for (const [what, result] of Object.entries(results))
		expect(result.ms, what).toBeLessThanOrEqual(INP_BUDGET_MS);
});
