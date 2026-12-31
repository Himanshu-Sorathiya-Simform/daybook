import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import {
	endedAmount,
	endedLine,
	groupGoals,
	progressLine,
	stillInText,
} from "../rows";

const f = GOLDEN_FORMATS;

const completed = (progressMinor: number, completedMinor = 3000000) =>
	goalItem("vacation", {
		record: {
			state: "completed",
			completedAt: "2027-03-28T06:00:00.000Z",
			completedMinor,
		},
		money: { progressMinor },
	});
const archived = (progressMinor: number, archivedAt = "2026-07-04T06:00:00.000Z") =>
	goalItem("vacation", {
		record: { state: "archived", archivedAt },
		money: { progressMinor },
	});

test("groupGoals keeps the server's order inside each state", () => {
	const items = [
		goalItem("vacation"),
		goalItem("emergencyFund"),
		{ ...completed(0), id: "c1" },
		{ ...completed(0), id: "c2" },
		{ ...archived(0), id: "a1" },
	];
	const groups = groupGoals(items);
	expect(groups.active.map((goal) => goal.name)).toEqual([
		"Vacation",
		"Emergency fund",
	]);
	expect(groups.completed.map((goal) => goal.id)).toEqual(["c1", "c2"]);
	expect(groups.archived.map((goal) => goal.id)).toEqual(["a1"]);
	expect(groupGoals([])).toEqual({ active: [], completed: [], archived: [] });
});

describe("stillInText", () => {
	test.each([
		[[200000], "₹2,000.00 still in it"],
		[[200000, 0], "₹2,000.00 still in them"],
		[[200000, 100], "₹2,001.00 still in them"],
		[[1], "₹0.01 still in it"],
		[[0, 0], null],
		[[], null],
	])("%j", (amounts, expected) => {
		const goals = amounts.map((progressMinor) => ({ progressMinor }));
		expect(stillInText(goals, f)).toBe(expected);
	});
});

describe("progressLine", () => {
	test("golden, with a date and without", () => {
		expect(progressLine(goalItem("vacation"), f)).toBe("16.7% · by 31 Mar 2027");
		expect(progressLine(goalItem("emergencyFund"), f)).toBe("10.0% · no date");
	});

	// AC-F06-34, BR-F06-18
	test.each([
		[2999000, "99.9%"],
		[3000000, "100.0%"],
		[3360000, "112.0%"],
		[0, "0.0%"],
	])("%i of 30,000.00 is %s", (progressMinor, expected) => {
		const goal = goalItem("vacation", { money: { progressMinor } });
		expect(progressLine(goal, f)).toBe(`${expected} · by 31 Mar 2027`);
	});
});

describe("ended rows (BR-F06-22)", () => {
	test("a completed one says what it reached, also once emptied (D-680)", () => {
		expect(endedAmount(completed(0), f)).toBe("Reached ₹30,000.00");
		expect(endedAmount(completed(0, 3360000), f)).toBe("Reached ₹33,600.00");
	});

	test("an archived one says how far it came", () => {
		expect(endedAmount(archived(500000), f)).toBe("₹5,000.00 of ₹30,000.00");
	});

	test("the day it ended, and what is left in it", () => {
		expect(endedLine(completed(3000000), f)).toBe(
			"Completed 28 Mar 2027 · ₹30,000.00 still in it",
		);
		expect(endedLine(archived(0), f)).toBe(
			"Archived 4 Jul 2026 · Nothing left in it",
		);
	});

	test("a missing day is left out, never shown as 1970", () => {
		const goal = goalItem("vacation", {
			record: { state: "archived", archivedAt: null },
			money: { progressMinor: 0 },
		});
		expect(endedLine(goal, f)).toBe("Archived · Nothing left in it");
	});

	test("the day is the profile zone's, not UTC's", () => {
		// 00:30 on 5 July in Kolkata.
		const goal = archived(0, "2026-07-04T19:00:00.000Z");
		expect(endedLine(goal, f)).toMatch(/^Archived 5 Jul 2026/);
		expect(endedLine(goal, { ...f, timezone: "America/New_York" })).toMatch(
			/^Archived 4 Jul 2026/,
		);
	});
});
