import { describe, expect, test } from "vitest";

import {
	budgetBars,
	budgetsHref,
	budgetsTodayShare,
	budgetsTotal,
	NOT_BUDGETED_NAMED,
	notBudgetedLine,
} from "../budgets";
import { dashboardAnswer, novemberAnswer } from "./fixtures";

const IN = {
	today: "2026-11-02",
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
} as const;

describe("the Budgets widget's bars on golden October (BR-F08-09, AC-F08-32)", () => {
	const bars = budgetBars(dashboardAnswer(), IN);
	const of = (category: string) => bars.find((bar) => bar.category === category)!;

	test("lists the answer's top Budgets in its order", () => {
		expect(bars.map((bar) => bar.category)).toEqual([
			"entertainment",
			"food",
			"shopping",
			"transportation",
		]);
	});

	test.each([
		[
			"entertainment",
			"Over by ₹1,148.00",
			"₹2,148.00 of ₹1,000.00 · 214.8% · Over budget",
		],
		[
			"food",
			"Over by ₹1,220.00",
			"₹6,220.00 of ₹5,000.00 · 124.4% · Over budget",
		],
		["shopping", "₹0.00 left", "₹3,000.00 of ₹3,000.00 · 100.0% · At limit"],
		[
			"transportation",
			"₹200.00 left",
			"₹1,800.00 of ₹2,000.00 · 90.0% · Nearing limit",
		],
	])("%s reads %s and %s, the state in words", (category, headline, figures) => {
		expect(of(category)).toMatchObject({ headline, figures });
	});

	test("the headline's colour follows F04's state: over in the over colour, at and near in the warning colour", () => {
		expect(of("entertainment").tone).toBe("text-neg");
		expect(of("food").tone).toBe("text-neg");
		expect(of("shopping").tone).toBe("text-warn");
		expect(of("transportation").tone).toBe("text-warn");
	});

	test("a Budget on track is in the plain ink", () => {
		const answer = dashboardAnswer();
		const [first] = answer.budgets.top;
		const ok = budgetBars(
			{
				...answer,
				budgets: {
					...answer.budgets,
					top: [
						{
							...first!,
							spentMinor: 20000,
							utilizationTenths: 200,
							state: "ok",
						},
					],
				},
			},
			IN,
		);
		expect(ok[0]?.tone).toBe("text-ink");
	});

	test("each bar opens the month's Transactions in its category", () => {
		expect(of("food").href).toBe(
			"/transactions?from=2026-10-01&to=2026-10-31&cat=food",
		);
		expect(of("entertainment").href).toContain("cat=entertainment");
	});

	test("the bar's tracks use the answer's utilization", () => {
		expect(of("entertainment").utilizationTenths).toBe(2148);
		expect(of("transportation").utilizationTenths).toBe(900);
	});

	test("a row's link is named by its category, headline and figures", () => {
		expect(of("food").name).toBe(
			"Food, Over by ₹1,220.00, ₹6,220.00 of ₹5,000.00 · 124.4% · Over budget",
		);
	});

	test("a month without Budgets has no bars", () => {
		const answer = dashboardAnswer();
		expect(
			budgetBars({ ...answer, budgets: { ...answer.budgets, top: [] } }, IN),
		).toEqual([]);
	});

	test("amounts follow the profile's currency and locale", () => {
		const [first] = budgetBars(dashboardAnswer(), {
			currency: "JPY",
			numberLocale: "ja-JP",
			dateLocale: "ja-JP",
		});
		expect(first?.headline).toBe("Over by ￥114,800");
	});
});

describe("today's mark (BR-F08-09)", () => {
	test("is today's share of the month, in the current month", () => {
		expect(budgetsTodayShare(novemberAnswer(), "2026-11-02")).toBeCloseTo(
			2 / 30,
		);
		expect(budgetsTodayShare(novemberAnswer(), "2026-11-30")).toBe(1);
	});

	test("a past month has no mark", () => {
		expect(budgetsTodayShare(dashboardAnswer(), "2026-11-02")).toBeUndefined();
	});

	test("February is as long as its own days", () => {
		expect(
			budgetsTodayShare({ month: "2027-02", partial: true }, "2027-02-14"),
		).toBe(14 / 28);
	});
});

describe("Total budgeted (BR-F08-09, AC-F08-32)", () => {
	test("golden October is ₹13,168.00 of ₹11,000.00 and over by ₹2,168.00", () => {
		expect(budgetsTotal(dashboardAnswer().budgets.overall, IN)).toEqual({
			of: "₹13,168.00 of ₹11,000.00",
			result: "Over by ₹2,168.00",
			over: true,
		});
	});

	test("under the limit it reads what is left", () => {
		const overall = { ...dashboardAnswer().budgets.overall, spentMinor: 500000 };
		expect(budgetsTotal(overall, IN)).toEqual({
			of: "₹5,000.00 of ₹11,000.00",
			result: "₹6,000.00 left",
			over: false,
		});
	});

	test("exactly at the limit is not over", () => {
		const overall = {
			...dashboardAnswer().budgets.overall,
			spentMinor: 1100000,
		};
		expect(budgetsTotal(overall, IN)).toMatchObject({
			result: "₹0.00 left",
			over: false,
		});
	});

	test("one minor unit over is over", () => {
		const overall = {
			...dashboardAnswer().budgets.overall,
			spentMinor: 1100001,
		};
		expect(budgetsTotal(overall, IN)).toMatchObject({
			result: "Over by ₹0.01",
			over: true,
		});
	});
});

describe("the Not budgeted line (BR-F08-09, AC-F08-32)", () => {
	const row = (
		category: "housing" | "food" | "travel" | "health" | "loans",
		outMinor: number,
	) => ({
		category,
		outMinor,
	});

	test("golden October names Housing", () => {
		expect(notBudgetedLine(dashboardAnswer().budgets.unbudgeted, IN)).toBe(
			"Not budgeted: Housing ₹18,000.00",
		);
	});

	test("names the 2 largest and no more with exactly 2", () => {
		expect(NOT_BUDGETED_NAMED).toBe(2);
		expect(
			notBudgetedLine([row("housing", 1800000), row("food", 20000)], IN),
		).toBe("Not budgeted: Housing ₹18,000.00, Food ₹200.00");
	});

	test("counts the rest as 'and N more'", () => {
		expect(
			notBudgetedLine(
				[
					row("housing", 1800000),
					row("food", 20000),
					row("travel", 5000),
					row("health", 4000),
					row("loans", 100),
				],
				IN,
			),
		).toBe("Not budgeted: Housing ₹18,000.00, Food ₹200.00 and 3 more");
	});

	test("one more reads 'and 1 more'", () => {
		expect(
			notBudgetedLine(
				[row("housing", 1800000), row("food", 20000), row("travel", 5000)],
				IN,
			),
		).toBe("Not budgeted: Housing ₹18,000.00, Food ₹200.00 and 1 more");
	});

	test("is left out when every category with spending has a Budget", () => {
		expect(notBudgetedLine([], IN)).toBeNull();
	});
});

describe("the Budgets page link (BR-F08-09)", () => {
	test("opens the page for the month", () => {
		expect(budgetsHref("2026-10")).toBe("/budgets?month=2026-10");
	});
});
