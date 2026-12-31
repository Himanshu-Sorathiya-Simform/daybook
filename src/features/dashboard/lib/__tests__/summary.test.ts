import { describe, expect, test } from "vitest";

import { dashboardAnswer } from "./fixtures";
import {
	dayDate,
	dayHref,
	dayOfDate,
	dayOuts,
	incomeHref,
	netSplit,
	spentHref,
	todayOfMonth,
	toGoalsHref,
} from "../summary";

describe("dayOuts (BR-F08-30)", () => {
	// F08 section 5: October's Out by day.
	test("golden October: the 1st, 4th, 5th, 7th, 9th, 11th, 12th, 14th, 19th and 31st", () => {
		const outs = dayOuts(dashboardAnswer().daily, "2026-10");
		expect(outs).toHaveLength(31);
		const days = outs
			.map((out, index) => [index + 1, out])
			.filter(([, out]) => out !== 0);
		expect(days).toEqual([
			[1, 1800000],
			[4, 230000],
			[5, 64900],
			[7, 450000],
			[9, -150000],
			[11, 180000],
			[12, 149900],
			[14, 290000],
			[19, 64000],
			[31, 38000],
		]);
	});

	test("leaves the month before out: September's days never reach October's", () => {
		const outs = dayOuts(dashboardAnswer().daily, "2026-10");
		expect(outs[2]).toBe(0);
		expect(outs[7]).toBe(0);
		expect(outs.reduce((sum, out) => sum + out, 0)).toBe(3116800);
	});

	test("September's own days, from the same list", () => {
		const outs = dayOuts(dashboardAnswer().daily, "2026-09");
		expect(outs).toHaveLength(30);
		expect(outs.reduce((sum, out) => sum + out, 0)).toBe(2804900);
	});

	test.each([
		["February in a common year", "2026-02", 28],
		["February in a leap year", "2028-02", 29],
		["a 30-day month", "2026-04", 30],
		["a 31-day month", "2026-12", 31],
	])("%s has %i days, every one 0 without entries", (_what, month, days) => {
		const outs = dayOuts([], month);
		expect(outs).toHaveLength(days);
		expect(outs.every((out) => out === 0)).toBe(true);
	});

	test("a day listed twice adds up", () => {
		expect(
			dayOuts(
				[
					{ date: "2026-10-05", outMinor: 100 },
					{ date: "2026-10-05", outMinor: 250 },
				],
				"2026-10",
			)[4],
		).toBe(350);
	});

	test("a refund day stays negative, a day of refunds and expenses nets", () => {
		expect(
			dayOuts([{ date: "2026-10-09", outMinor: -150000 }], "2026-10")[8],
		).toBe(-150000);
	});

	test("an entry for another year's same month is not this month's", () => {
		expect(
			dayOuts([{ date: "2025-10-05", outMinor: 100 }], "2026-10").every(
				(out) => out === 0,
			),
		).toBe(true);
	});

	test("an unsorted list reads the same", () => {
		const daily = [...dashboardAnswer().daily].reverse();
		expect(dayOuts(daily, "2026-10")).toEqual(
			dayOuts(dashboardAnswer().daily, "2026-10"),
		);
	});

	test("an empty list is every day 0", () => {
		expect(dayOuts([], "2026-10").every((out) => out === 0)).toBe(true);
	});
});

describe("todayOfMonth (BR-F08-30)", () => {
	test("the current month's today is the profile's day", () => {
		expect(todayOfMonth({ partial: true }, "2026-11-02")).toBe(2);
		expect(todayOfMonth({ partial: true }, "2026-11-30")).toBe(30);
		expect(todayOfMonth({ partial: true }, "2026-11-01")).toBe(1);
	});

	test("a past month has none, so every day is chosen", () => {
		expect(todayOfMonth({ partial: false }, "2026-11-02")).toBeUndefined();
	});
});

describe("dayDate and dayOfDate", () => {
	test.each([
		["2026-10", 1, "2026-10-01"],
		["2026-10", 9, "2026-10-09"],
		["2026-10", 31, "2026-10-31"],
		["2028-02", 29, "2028-02-29"],
	])("%s day %i is %s", (month, day, date) => {
		expect(dayDate(month, day)).toBe(date);
		expect(dayOfDate(date)).toBe(day);
	});
});

describe("netSplit (BR-F08-08, D-25)", () => {
	// F08 section 5: net 53,832.00, To Goals 7,000.00.
	test("golden October: To Goals is its share of net savings", () => {
		const split = netSplit(5383200, 700000);
		expect(split.kind).toBe("split");
		expect(split).toMatchObject({ toGoalsShare: 700000 / 5383200 });
	});

	test.each([
		["nothing to Goals is an empty share", 5383200, 0, 0],
		[
			"withdrawals from Goals, a negative To Goals, draw no accent",
			5383200,
			-100000,
			0,
		],
		[
			"Goals taking more than the month saved cap at the whole bar",
			500000,
			700000,
			1,
		],
		["all of net savings to Goals is the whole bar", 700000, 700000, 1],
	])("%s", (_name, net, toGoals, share) => {
		expect(netSplit(net, toGoals)).toEqual({
			kind: "split",
			toGoalsShare: share,
		});
	});

	test("net savings of zero is an empty split, not a divide by zero", () => {
		expect(netSplit(0, 0)).toEqual({ kind: "split", toGoalsShare: 0 });
		expect(netSplit(0, 100)).toEqual({ kind: "split", toGoalsShare: 0 });
	});

	// F08 section 5, November: net −18,420.00.
	test("net savings below zero is the below-zero form", () => {
		expect(netSplit(-1842000, 0)).toEqual({ kind: "below" });
		expect(netSplit(-1, 100)).toEqual({ kind: "below" });
	});
});

describe("the links into Transactions (BR-F08-08, BR-F08-31)", () => {
	test("Spent opens the month's expenses and refunds", () => {
		expect(spentHref("2026-10", "INR")).toBe(
			"/transactions?from=2026-10-01&to=2026-10-31&type=expense,refund",
		);
	});

	test("Income opens the month's income", () => {
		expect(incomeHref("2026-10", "INR")).toBe(
			"/transactions?from=2026-10-01&to=2026-10-31&type=income",
		);
	});

	test("To Goals opens the month's contributions and withdrawals", () => {
		expect(toGoalsHref("2026-10", "INR")).toBe(
			"/transactions?from=2026-10-01&to=2026-10-31&type=goal_contribution,goal_withdrawal",
		);
	});

	test("a month's last day is its real last day", () => {
		expect(spentHref("2028-02", "INR")).toContain("to=2028-02-29");
		expect(spentHref("2026-02", "INR")).toContain("to=2026-02-28");
		expect(spentHref("2026-11", "INR")).toContain("to=2026-11-30");
	});

	test("a day opens that day alone", () => {
		expect(dayHref("2026-10-09", "INR")).toBe(
			"/transactions?from=2026-10-09&to=2026-10-09",
		);
	});
});

test("the smallest amounts still have a share", () => {
	expect(netSplit(1, 1)).toEqual({ kind: "split", toGoalsShare: 1 });
	expect(netSplit(4, 1)).toEqual({ kind: "split", toGoalsShare: 0.25 });
});
