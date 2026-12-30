import { describe, expect, test } from "vitest";

import { GOLDEN_FORMATS as IN, goalItem } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { goalRows } from "../goals";
import { dashboardAnswer, dashboardGoal } from "./fixtures";

const one = (item: Partial<GoalItem>, formats = IN) =>
	goalRows([dashboardGoal(goalItem("vacation", { item }))], formats)[0]!;

// AC-F08-34
describe("goalRows (BR-F08-13)", () => {
	test("golden: Vacation with its monthly amount, then Emergency fund without one", () => {
		const [vacation, fund] = goalRows(dashboardAnswer().goals, IN);
		expect(vacation).toEqual({
			id: goalItem("vacation").id,
			name: "Vacation",
			icon: "plane",
			color: "teal",
			percentTenths: 167,
			locked: false,
			percent: "16.7%",
			figures: "₹5,000.00 of ₹30,000.00",
			need: "₹6,250.00 a month to make March",
			href: `/goals?open=${goalItem("vacation").id}`,
			label: "Vacation, 16.7%, ₹5,000.00 of ₹30,000.00, ₹6,250.00 a month to make March",
		});
		expect(fund).toMatchObject({
			percent: "10.0%",
			figures: "₹10,000.00 of ₹1,00,000.00",
			need: null,
			label: "Emergency fund, 10.0%, ₹10,000.00 of ₹1,00,000.00",
		});
	});

	test("a locked Goal says so after its name", () => {
		expect(one({ locked: true })).toMatchObject({
			locked: true,
			label: "Vacation, Locked, 16.7%, ₹5,000.00 of ₹30,000.00, ₹6,250.00 a month to make March",
		});
	});

	test.each(["none", "dueThisMonth", "passed", "reached"] as const)(
		"a Goal that is %s names no monthly amount",
		(requiredStatus) => {
			const row = one({ requiredStatus });
			expect(row.need).toBeNull();
			expect(row.label).toBe("Vacation, 16.7%, ₹5,000.00 of ₹30,000.00");
		},
	);

	test("past the target, the percent and the amounts say how far", () => {
		const row = one({
			progressMinor: 3300000,
			percentTenths: 1100,
			requiredStatus: "reached",
		});
		expect(row).toMatchObject({
			percent: "110.0%",
			percentTenths: 1100,
			figures: "₹33,000.00 of ₹30,000.00",
		});
	});

	test("an empty Goal reads zero", () => {
		expect(one({ progressMinor: 0, percentTenths: 0 })).toMatchObject({
			percent: "0.0%",
			figures: "₹0.00 of ₹30,000.00",
		});
	});

	test("a date a year or more away names its year", () => {
		expect(one({ targetDate: "2028-03-31" }).need).toBe(
			"₹6,250.00 a month to make March 2028",
		);
	});

	test("follows the profile's currency and number format", () => {
		const row = one(
			{},
			{ ...IN, currency: "EUR", numberLocale: "de-DE", dateLocale: "de-DE" },
		);
		expect(row.figures).toBe("5.000,00\u00a0€ of 30.000,00\u00a0€");
		expect(row.need).toContain("März");
	});

	test("keeps the answer's order, and no Goals give no rows", () => {
		const goals = [...dashboardAnswer().goals].reverse();
		expect(goalRows(goals, IN).map((row) => row.name)).toEqual([
			"Emergency fund",
			"Vacation",
		]);
		expect(goalRows([], IN)).toEqual([]);
	});
});
