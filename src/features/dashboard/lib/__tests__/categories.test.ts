import { describe, expect, test } from "vitest";

import { categoryBars, categoryRows, BAR_CATEGORIES } from "../categories";
import { dashboardAnswer } from "./fixtures";

const IN = { currency: "INR", numberLocale: "hi-IN-u-nu-latn" } as const;

const month = { month: "2026-10", currency: "INR" } as const;
const spend = (rows: [string, number][]) =>
	rows.map(([category, outMinor]) => ({ category, outMinor }));

describe("the bars of Spending by category (BR-F08-11, AC-F08-33)", () => {
	test("golden October's five categories are five bars, largest first, with no Other", () => {
		const bars = categoryBars(dashboardAnswer());
		expect(bars.map((bar) => [bar.category, bar.minor])).toEqual([
			["housing", 1800000],
			["food", 622000],
			["shopping", 300000],
			["entertainment", 214800],
			["transportation", 180000],
		]);
	});

	test("each bar opens the month's Transactions in its category", () => {
		const bars = categoryBars(dashboardAnswer());
		expect(bars[1]?.href).toBe(
			"/transactions?from=2026-10-01&to=2026-10-31&cat=food",
		);
	});

	test("the top 6 get a bar of their own and the rest are one Other that sums them", () => {
		expect(BAR_CATEGORIES).toBe(6);
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 9000],
				["food", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["gifts_donations", 300],
				["insurance", 200],
				["education", 100],
			]),
		});
		expect(bars.map((bar) => bar.category)).toEqual([
			"housing",
			"food",
			"shopping",
			"travel",
			"health",
			"loans",
			"other",
		]);
		expect(bars.at(-1)?.minor).toBe(600);
	});

	test("Other opens the month's Transactions in every category it groups", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 9000],
				["food", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["gifts_donations", 300],
				["insurance", 200],
			]),
		});
		const href = bars.at(-1)?.href ?? "";
		expect(href).toContain("from=2026-10-01&to=2026-10-31");
		expect(href).toContain("cat=gifts_donations,insurance");
		expect(href).not.toContain("housing");
	});

	test("exactly 6 categories need no Other", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 6],
				["food", 5],
				["shopping", 4],
				["travel", 3],
				["health", 2],
				["loans", 1],
			]),
		});
		expect(bars).toHaveLength(6);
		expect(bars.map((bar) => bar.category)).not.toContain("other");
	});

	test("7 categories are 6 bars and an Other of the one left", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 7],
				["food", 6],
				["shopping", 5],
				["travel", 4],
				["health", 3],
				["loans", 2],
				["insurance", 1],
			]),
		});
		expect(bars).toHaveLength(7);
		expect(bars.at(-1)).toMatchObject({ category: "other", minor: 1 });
		expect(bars.at(-1)?.href).toContain("cat=insurance");
	});

	test("the category Other among the top 6 takes the rest into its own bar (D-653)", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 9000],
				["other", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["gifts_donations", 300],
				["insurance", 200],
			]),
		});
		expect(bars.filter((bar) => bar.category === "other")).toHaveLength(1);
		const other = bars.find((bar) => bar.category === "other");
		expect(other?.minor).toBe(8500);
		expect(other?.href).toContain("cat=gifts_donations,insurance,other");
		expect(bars).toHaveLength(6);
	});

	test("categories with no spending are left out", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 5000],
				["food", 0],
			]),
		});
		expect(bars.map((bar) => bar.category)).toEqual(["housing"]);
	});

	test("a negative category stays, last, and is drawn at zero by the bars", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["shopping", -500],
				["food", 2000],
			]),
		});
		expect(bars.map((bar) => [bar.category, bar.minor])).toEqual([
			["food", 2000],
			["shopping", -500],
		]);
	});

	test("negatives in the rest reduce Other's sum", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 9000],
				["food", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["gifts_donations", 300],
				["insurance", -100],
			]),
		});
		expect(bars.at(-1)).toMatchObject({ category: "other", minor: 200 });
	});

	test("an Other that nets to zero is left out", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["housing", 9000],
				["food", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["gifts_donations", 100],
				["insurance", -100],
			]),
		});
		expect(bars).toHaveLength(6);
	});

	test("an unsorted answer is ranked by spending", () => {
		const bars = categoryBars({
			...month,
			categories: spend([
				["food", 100],
				["housing", 900],
			]),
		});
		expect(bars.map((bar) => bar.category)).toEqual(["housing", "food"]);
	});

	test("no categories give no bars", () => {
		expect(categoryBars({ ...month, categories: [] })).toEqual([]);
	});
});

describe("View as table's rows (D-117, D-653)", () => {
	test("golden October lists every category with its amount and its share of 31,168.00", () => {
		expect(categoryRows(dashboardAnswer().categories, IN)).toEqual([
			{ key: "housing", head: "Housing", cells: ["₹18,000.00", "57.8%"] },
			{ key: "food", head: "Food", cells: ["₹6,220.00", "20.0%"] },
			{ key: "shopping", head: "Shopping", cells: ["₹3,000.00", "9.6%"] },
			{
				key: "entertainment",
				head: "Entertainment",
				cells: ["₹2,148.00", "6.9%"],
			},
			{
				key: "transportation",
				head: "Transportation",
				cells: ["₹1,800.00", "5.8%"],
			},
		]);
	});

	test("lists all categories, with no Other grouping", () => {
		const rows = categoryRows(
			spend([
				["housing", 9000],
				["food", 8000],
				["shopping", 7000],
				["travel", 6000],
				["health", 5000],
				["loans", 4000],
				["insurance", 100],
			]),
			IN,
		);
		expect(rows).toHaveLength(7);
		expect(rows.at(-1)?.head).toBe("Insurance");
	});

	test("a negative category shows its negative amount and 0.0%", () => {
		const rows = categoryRows(
			spend([
				["food", 2000],
				["shopping", -500],
			]),
			IN,
		);
		expect(rows[1]).toEqual({
			key: "shopping",
			head: "Shopping",
			cells: ["−₹5.00", "0.0%"],
		});
		expect(rows[0]?.cells[1]).toBe("100.0%");
	});

	test("every category below zero has no spending to share", () => {
		const rows = categoryRows(spend([["food", -100]]), IN);
		expect(rows[0]?.cells).toEqual(["−₹1.00", "—"]);
	});

	test("zero categories are left out", () => {
		expect(categoryRows(spend([["food", 0]]), IN)).toEqual([]);
	});
});
