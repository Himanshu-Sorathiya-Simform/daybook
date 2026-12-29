// @vitest-environment node
import { describe, expect, test } from "vitest";

import { shareSuggestions, suggestedMinor } from "../suggest";

type Goal = Parameters<typeof shareSuggestions>[0][number];
const goal = (id: string, changes: Partial<Goal> = {}): Goal => ({
	id,
	state: "active",
	locked: false,
	requiredStatus: "none",
	remainingMinor: 9000000,
	startNowMinor: null,
	paceMinor: 500000,
	addedThisMonthMinor: 0,
	...changes,
});
const vacation = goal("vacation", {
	requiredStatus: "monthly",
	remainingMinor: 2500000,
	startNowMinor: 500000,
	paceMinor: 250000,
});
const emergency = goal("emergency");

describe("one Goal's suggestion (BR-F06-42)", () => {
	test.each<[string, Partial<Goal>, number]>([
		[
			"due this month: all that remains, whatever the pace",
			{ requiredStatus: "dueThisMonth", remainingMinor: 900000 },
			900000,
		],
		["monthly: this month's share, not the pace", { ...vacation }, 500000],
		[
			"monthly with the share met: nothing, though the pace says more",
			{ ...vacation, startNowMinor: 0 },
			0,
		],
		["no date: the usual month", {}, 500000],
		["no date, part of it added", { addedThisMonthMinor: 200000 }, 300000],
		["no date, more than it added", { addedThisMonthMinor: 600000 }, 0],
		[
			"no date, money taken out this month",
			{ addedThisMonthMinor: -100000 },
			600000,
		],
		["no pace yet", { paceMinor: null }, 0],
		[
			"no pace yet, money taken out",
			{ paceMinor: null, addedThisMonthMinor: -5 },
			0,
		],
		["a pace below zero", { paceMinor: -100 }, 0],
		["at most what remains", { remainingMinor: 300000 }, 300000],
		["nothing remains", { remainingMinor: 0 }, 0],
		[
			"a date that passed: the usual month",
			{ requiredStatus: "passed" },
			500000,
		],
	])("%s", (_label, changes, expected) => {
		expect(suggestedMinor(goal("g", changes))).toBe(expected);
	});
});

describe("Share out (BR-F06-26, AC-F06-26)", () => {
	const amounts = (goals: Goal[], unallocated: number) =>
		shareSuggestions(goals, unallocated).map((item) => [
			item.goalId,
			item.amountMinor,
		]);

	test("golden: 5,000.00 for each", () => {
		expect(amounts([vacation, emergency], 8936300)).toEqual([
			["vacation", 500000],
			["emergency", 500000],
		]);
	});

	test("6,000.00 unallocated: 5,000.00, then the 1,000.00 left", () => {
		expect(amounts([vacation, emergency], 600000)).toEqual([
			["vacation", 500000],
			["emergency", 100000],
		]);
	});

	test.each([
		["exactly enough for one", 500000, [500000, 0]],
		["nothing", 0, [0, 0]],
		["less than nothing", -1, [0, 0]],
		["one unit", 1, [1, 0]],
	])("%s unallocated", (_label, unallocated, expected) => {
		expect(
			amounts([vacation, emergency], unallocated).map(([, amount]) => amount),
		).toEqual(expected);
	});

	test("keeps the order it is given", () => {
		expect(amounts([emergency, vacation], 600000)).toEqual([
			["emergency", 500000],
			["vacation", 100000],
		]);
	});

	test("leaves out Goals that take no money or need none, and spends nothing on them", () => {
		const list = [
			goal("locked", { locked: true }),
			goal("completed", { state: "completed" }),
			goal("archived", { state: "archived" }),
			goal("reached", { requiredStatus: "reached", remainingMinor: 0 }),
			vacation,
		];
		expect(amounts(list, 500000)).toEqual([["vacation", 500000]]);
		expect(amounts([], 500000)).toEqual([]);
	});

	test("includes a Goal one unit below its target", () => {
		expect(amounts([goal("near", { remainingMinor: 1 })], 500000)).toEqual([
			["near", 1],
		]);
	});

	test("lists a Goal with no suggestion at 0, so the user can fill it in", () => {
		expect(amounts([goal("new", { paceMinor: null })], 500000)).toEqual([
			["new", 0],
		]);
	});
});
