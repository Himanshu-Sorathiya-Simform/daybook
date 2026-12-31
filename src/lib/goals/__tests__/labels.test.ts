import { describe, expect, test } from "vitest";

import { goalColor, overSavingText, requiredLine, targetMonthName } from "../labels";
import { GOAL_COLORS } from "../model";
import { goalItem, GOLDEN_FORMATS } from "./fixtures";

const f = GOLDEN_FORMATS;

describe("goalColor (BR-F06-04)", () => {
	test("names the color's own variable, one for each color", () => {
		expect(goalColor("teal")).toBe("var(--goal-teal)");
		expect(new Set(GOAL_COLORS.map(goalColor)).size).toBe(GOAL_COLORS.length);
	});
});

describe("targetMonthName (BR-F06-34)", () => {
	test.each([
		["this month", "2026-11-02", "2026-11", "November"],
		["later this year", "2026-11-02", "2026-12", "December"],
		["4 months away, past the year's end", "2026-11-02", "2027-03", "March"],
		["11 months away", "2026-11-02", "2027-10", "October"],
		["exactly 12 months away", "2026-11-02", "2027-11", "November 2027"],
		["16 months away", "2026-11-02", "2028-03", "March 2028"],
		["30 years away", "2026-11-02", "2056-11", "November 2056"],
		[
			"11 months away from January, same year",
			"2026-01-31",
			"2026-12",
			"December",
		],
		["12 months away from January", "2026-01-31", "2027-01", "January 2027"],
		["the next month on 31 December", "2026-12-31", "2027-01", "January"],
	])("%s", (_what, today, month, expected) => {
		expect(targetMonthName(month, { ...f, today })).toBe(expected);
	});

	test("the words are the date locale's own", () => {
		expect(targetMonthName("2027-03", { ...f, dateLocale: "de-DE" })).toBe(
			"März",
		);
		expect(targetMonthName("2028-03", { ...f, dateLocale: "de-DE" })).toBe(
			"März 2028",
		);
	});
});

describe("requiredLine (BR-F06-22, BR-F08-13)", () => {
	test("golden Vacation needs 6,250.00 a month to make March", () => {
		expect(requiredLine(goalItem("vacation"), f)).toBe(
			"₹6,250.00 a month to make March",
		);
	});

	test("a date a year or more away names its year", () => {
		const goal = goalItem("vacation", { record: { targetDate: "2028-03-31" } });
		// 25,000.00 ÷ 16 months.
		expect(requiredLine(goal, f)).toBe("₹1,562.50 a month to make March 2028");
	});

	test("an amount that does not divide is rounded up to the paisa", () => {
		const goal = goalItem("vacation", {
			record: { targetMinor: 1500000, targetDate: "2027-02-28" },
		});
		expect(requiredLine(goal, f)).toBe("₹3,333.34 a month to make February");
	});

	test.each([
		["no target date", goalItem("emergencyFund")],
		["reached", goalItem("vacation", { money: { progressMinor: 3000000 } })],
		["passed", goalItem("vacation", { record: { targetDate: "2026-11-01" } })],
		[
			"due this month",
			goalItem("vacation", { record: { targetDate: "2026-11-30" } }),
		],
		[
			"due today",
			goalItem("vacation", { record: { targetDate: "2026-11-02" } }),
		],
		["completed", goalItem("vacation", { record: { state: "completed" } })],
		["archived", goalItem("vacation", { record: { state: "archived" } })],
	])("a Goal that is %s has none", (_what, goal) => {
		expect(requiredLine(goal, f)).toBeNull();
	});

	test("a locked Goal still says what it would take", () => {
		const goal = goalItem("vacation", { item: { locked: true } });
		expect(requiredLine(goal, f)).toBe("₹6,250.00 a month to make March");
	});

	test("an answer without its amount or date writes nothing, never null", () => {
		const goal = goalItem("vacation");
		expect(requiredLine({ ...goal, requiredMonthlyMinor: null }, f)).toBeNull();
		expect(requiredLine({ ...goal, targetDate: null }, f)).toBeNull();
	});

	test.each([
		[
			"yen, with no decimals",
			"JPY",
			"ja-JP",
			"en-US",
			"￥625,000 a month to make March",
		],
		[
			"dinar, with three",
			"KWD",
			"en-US",
			"en-US",
			"KWD 625.000 a month to make March",
		],
		[
			"euro in German",
			"EUR",
			"de-DE",
			"de-DE",
			"6.250,00 € a month to make März",
		],
	] as const)("%s", (_what, currency, numberLocale, dateLocale, expected) => {
		const line = requiredLine(goalItem("vacation"), {
			...f,
			currency,
			numberLocale,
			dateLocale,
		});
		expect(line?.replaceAll("\u00a0", " ")).toBe(expected);
	});
});

// AC-F06-42
describe("the over-saving warning (BR-F06-17)", () => {
	const warn = (added: number, unallocated: number) =>
		overSavingText(added, unallocated, GOLDEN_FORMATS);

	test("one paisa more than golden's unallocated savings warns, all of it does not", () => {
		expect(warn(8936300, 8936300)).toBeNull();
		expect(warn(8936301, 8936300)).toBe(
			"This is more than your unallocated savings of ₹89,363.00. You can still save it.",
		);
	});

	test("nothing unallocated, or less, reads as 0.00", () => {
		const none =
			"This is more than your unallocated savings of ₹0.00. You can still save it.";
		expect(warn(1, 0)).toBe(none);
		expect(warn(1, -500000)).toBe(none);
	});

	test("adding nothing never warns", () => {
		expect(warn(0, -1)).toBeNull();
		expect(warn(0, 0)).toBeNull();
	});
});
