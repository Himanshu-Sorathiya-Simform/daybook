import { describe, expect, test } from "vitest";

import { goalSummary, type GoalSummaryInput } from "../summary";

/** The summary of `GET /api/goals` (BR-F06-36, D-683, AC-F06-24), from plain figures. */

const LOCKS = { activeCount: 2, limit: 3, lockedCount: 0, needsChoice: false };

const month = (
	key: string,
	netMinor: number,
	spendingMinor: number,
	toGoalsMinor = 0,
) => ({ key, netMinor, spendingMinor, toGoalsMinor });

// golden: Monthly totals; the all-time figures to 2 November.
const GOLDEN: GoalSummaryInput = {
	today: "2026-11-02",
	locks: LOCKS,
	total: { netMinor: 10436300, spendingMinor: 7763700, toGoalsMinor: 1500000 },
	firstOn: "2026-09-01",
	months: [
		month("2026-09", 6895100, 2804900, 800000),
		month("2026-10", 5383200, 3116800, 700000),
		month("2026-11", -1842000, 1842000),
	],
};

const summary = (changes: Partial<GoalSummaryInput> = {}) =>
	goalSummary({ ...GOLDEN, ...changes });

test("golden, every figure (F06 section 5)", () => {
	expect(summary()).toEqual({
		...LOCKS,
		savedMinor: 1500000,
		unallocatedAllTimeMinor: 8936300,
		netSavingsAllTimeMinor: 10436300,
		toGoals: { thisMonthMinor: 0, lastMonthMinor: 700000 },
		keptMonthlyMinor: 6139150,
		spentMonthlyMinor: 2960850,
	});
});

test("the locks pass through as they are, and no limit is null", () => {
	const locks = {
		activeCount: 5,
		limit: null,
		lockedCount: 2,
		needsChoice: true,
	};
	expect(summary({ locks })).toMatchObject(locks);
});

test("no Transactions: zeros, and null averages", () => {
	expect(
		summary({
			total: { netMinor: 0, spendingMinor: 0, toGoalsMinor: 0 },
			firstOn: null,
			months: [],
		}),
	).toEqual({
		...LOCKS,
		savedMinor: 0,
		unallocatedAllTimeMinor: 0,
		netSavingsAllTimeMinor: 0,
		toGoals: { thisMonthMinor: 0, lastMonthMinor: 0 },
		keptMonthlyMinor: null,
		spentMonthlyMinor: null,
	});
});

describe("the averages", () => {
	const averages = (changes: Partial<GoalSummaryInput>) => {
		const { keptMonthlyMinor, spentMonthlyMinor } = summary(changes);
		return [keptMonthlyMinor, spentMonthlyMinor];
	};

	test("a first Transaction this month, even on its first day, gives null", () => {
		const months = [month("2026-11", -500, 500)];
		expect(averages({ firstOn: "2026-11-01", months })).toEqual([null, null]);
	});

	test("one on the last day of last month divides by 1", () => {
		const months = [month("2026-10", 900, 100), month("2026-11", 5, 5)];
		expect(averages({ firstOn: "2026-10-31", months })).toEqual([900, 100]);
	});

	test("an empty month between two others counts", () => {
		const months = [month("2026-08", 300, 600), month("2026-10", 600, 300)];
		expect(averages({ firstOn: "2026-08-20", months })).toEqual([300, 300]);
	});

	test("only the 3 months before this one count, whatever came earlier", () => {
		const months = [
			month("2026-07", 99999, 99999),
			month("2026-08", 3, 30),
			month("2026-09", 3, 30),
			month("2026-10", 3, 30),
			month("2026-11", 99999, 99999),
		];
		expect(averages({ firstOn: "2020-01-01", months })).toEqual([3, 30]);
	});

	test("three full months with nothing in them average to 0, not null", () => {
		expect(averages({ firstOn: "2020-01-01", months: [] })).toEqual([0, 0]);
	});

	test("round half away from zero, below zero too", () => {
		const months = [month("2026-09", -1, 1), month("2026-10", 0, 0)];
		expect(averages({ firstOn: "2026-09-01", months })).toEqual([-1, 1]);
	});

	test("cross a year", () => {
		const months = [
			month("2025-11", 30, 3),
			month("2025-12", 30, 3),
			month("2026-01", 999, 999),
		];
		expect(
			averages({ today: "2026-01-15", firstOn: "2025-11-30", months }),
		).toEqual([30, 3]);
	});

	test("a first Transaction dated next month, after a time zone change, gives null", () => {
		expect(averages({ firstOn: "2026-12-01", months: [] })).toEqual([
			null,
			null,
		]);
	});
});

describe("the money", () => {
	test("To Goals of a month can be negative", () => {
		const months = [month("2026-10", 0, 0, -300), month("2026-11", 0, 0, -200)];
		expect(summary({ months }).toGoals).toEqual({
			thisMonthMinor: -200,
			lastMonthMinor: -300,
		});
	});

	test("more in Goals than was kept leaves unallocated below zero", () => {
		const total = { netMinor: 100, spendingMinor: 0, toGoalsMinor: 250 };
		expect(summary({ total })).toMatchObject({
			savedMinor: 250,
			unallocatedAllTimeMinor: -150,
			netSavingsAllTimeMinor: 100,
		});
	});

	test("the months may come in any order", () => {
		expect(summary({ months: [...GOLDEN.months].reverse() })).toEqual(summary());
	});
});
