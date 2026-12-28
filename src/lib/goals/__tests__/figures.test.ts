// @vitest-environment node
import { describe, expect, test } from "vitest";

import {
	averagedMonths,
	compareGoals,
	createdMonth,
	goalFigures,
	type GoalMoney,
	goalPercentTenths,
	monthlyAverage,
	projectedMonth,
	remainingMinor,
	requiredMonthly,
} from "../figures";
import type { GoalState, RequiredStatus } from "../model";

/** Golden: 2 November 2026 in Kolkata (docs/03-golden-dataset.md). */
const CLOCK = { today: "2026-11-02", timezone: "Asia/Kolkata" };
const CREATED = "2026-09-01T06:30:00.000Z";

const vacation = {
	state: "active" as GoalState,
	targetMinor: 3000000,
	targetDate: "2027-03-31" as string | null,
	createdAt: CREATED,
};
const emergency = { ...vacation, targetMinor: 10000000, targetDate: null };

const money = (
	progressMinor: number,
	addedThisMonthMinor = 0,
	recentMonthsMinor: number[] = [0, 0, 0],
): GoalMoney => ({ progressMinor, addedThisMonthMinor, recentMonthsMinor });

/** Vacation in golden: 3,000.00 in September, 3,000.00 less 1,000.00 in October. */
const VACATION = money(500000, 0, [200000, 300000, 0]);
const EMERGENCY = money(1000000, 0, [500000, 500000, 0]);

describe("golden (F06 section 5, AC-F06-15)", () => {
	test("Vacation", () => {
		expect(goalFigures(vacation, VACATION, CLOCK)).toEqual({
			progressMinor: 500000,
			percentTenths: 167,
			remainingMinor: 2500000,
			requiredMonthlyMinor: 625000,
			requiredStatus: "monthly",
			paceMinor: 250000,
			projectedMonth: "2027-09",
			startNowMinor: 500000,
			paceStatus: "behind",
			addedThisMonthMinor: 0,
		});
	});

	test("Emergency fund", () => {
		expect(goalFigures(emergency, EMERGENCY, CLOCK)).toEqual({
			progressMinor: 1000000,
			percentTenths: 100,
			remainingMinor: 9000000,
			requiredMonthlyMinor: null,
			requiredStatus: "none",
			paceMinor: 500000,
			projectedMonth: "2028-05",
			startNowMinor: null,
			paceStatus: "noDate",
			addedThisMonthMinor: 0,
		});
	});

	// Section 5's table of actions, each made on 2 November.
	test.each([
		[
			"add 5,000.00",
			money(1000000, 500000, [200000, 300000, 0]),
			{
				percentTenths: 333,
				requiredMonthlyMinor: 500000,
				startNowMinor: 0,
				paceStatus: "onTime",
			},
		],
		[
			"take 2,000.00 out",
			money(300000, -200000, [200000, 300000, 0]),
			{
				percentTenths: 100,
				requiredMonthlyMinor: 675000,
				startNowMinor: 700000,
				paceStatus: "behind",
			},
		],
	])("Vacation after: %s", (_label, after, expected) => {
		expect(goalFigures(vacation, after, CLOCK)).toMatchObject(expected);
	});

	test("the averages of the summary: kept 61,391.50 and spent 29,608.50", () => {
		const count = averagedMonths("2026-09", "2026-11");
		expect(count).toBe(2);
		expect(monthlyAverage([5383200, 6895100, 0], count)).toBe(6139150);
		expect(monthlyAverage([3116800, 2804900, 0], count)).toBe(2960850);
	});
});

describe("the percent (D-693, AC-F06-34)", () => {
	test.each([
		[0, 3000000, 0],
		[1, 3000000, 0],
		[1500, 3000000, 1],
		[1499, 3000000, 0],
		[2998499, 3000000, 999],
		[2998500, 3000000, 999],
		[2999000, 3000000, 999],
		[2999999, 3000000, 999],
		[3000000, 3000000, 1000],
		[3001500, 3000000, 1001],
		[3360000, 3000000, 1120],
		[4500000, 3000000, 1500],
		[1, 1, 1000],
		[99999999998, 99999999999, 999],
	])("%i of %i is %i tenths", (progress, target, tenths) => {
		expect(goalPercentTenths(progress, target)).toBe(tenths);
	});
});

test("what remains is never below zero", () => {
	expect(remainingMinor(0, 100)).toBe(100);
	expect(remainingMinor(99, 100)).toBe(1);
	expect(remainingMinor(100, 100)).toBe(0);
	expect(remainingMinor(101, 100)).toBe(0);
});

describe("the required monthly amount (BR-F06-16, AC-F06-02)", () => {
	const required = (
		targetDate: string | null,
		progress = 0,
		today = "2026-11-15",
		state: GoalState = "active",
	) =>
		requiredMonthly(
			{ state, targetMinor: 1000000, targetDate },
			progress,
			today,
		);

	test("10,000.00 over 3 months rounds up to 3,333.34", () => {
		expect(required("2027-02-28")).toEqual({
			requiredStatus: "monthly",
			requiredMonthlyMinor: 333334,
		});
	});

	test.each([
		["today", "2026-11-15"],
		["tomorrow", "2026-11-16"],
		["the last day of this month", "2026-11-30"],
	])("a target %s is due this month, for all that remains", (_label, date) => {
		expect(required(date, 400000)).toEqual({
			requiredStatus: "dueThisMonth",
			requiredMonthlyMinor: 600000,
		});
	});

	test.each([
		["yesterday, in this month", "2026-11-14"],
		["the first of this month", "2026-11-01"],
		["the last day of last month", "2026-10-31"],
		["years ago", "2020-01-01"],
	])("a target %s has passed, with no amount", (_label, date) => {
		expect(required(date)).toEqual({
			requiredStatus: "passed",
			requiredMonthlyMinor: null,
		});
	});

	test.each([
		["the first of next month", "2026-12-01", 1000000],
		["the last of next month", "2026-12-31", 1000000],
		["across the year end", "2027-01-01", 500000],
		["a year ahead", "2027-11-30", 83334],
	])("a target on %s counts whole months", (_label, date, amount) => {
		expect(required(date)).toEqual({
			requiredStatus: "monthly",
			requiredMonthlyMinor: amount,
		});
	});

	test("on the last day of a month, the next day is a month away", () => {
		expect(required("2027-01-01", 0, "2026-12-31")).toEqual({
			requiredStatus: "monthly",
			requiredMonthlyMinor: 1000000,
		});
	});

	test.each([
		["no date", null],
		["a date ahead", "2027-03-31"],
		["a date that passed", "2026-10-31"],
	])("the target reached wins over %s", (_label, date) => {
		for (const progress of [1000000, 1000001]) {
			expect(required(date, progress)).toEqual({
				requiredStatus: "reached",
				requiredMonthlyMinor: null,
			});
		}
		expect(required(date, 999999).requiredStatus).not.toBe("reached");
	});

	test.each(["completed", "archived"] as const)(
		"a %s Goal has none, whatever its progress and date",
		(state) => {
			for (const date of [null, "2027-03-31", "2026-10-31"])
				for (const progress of [0, 1000000])
					expect(required(date, progress, "2026-11-15", state)).toEqual({
						requiredStatus: "none",
						requiredMonthlyMinor: null,
					});
		},
	);
});

describe("the months an average covers (D-683)", () => {
	test.each([
		["2026-11", 0],
		["2026-12", 0],
		["2026-10", 1],
		["2026-09", 2],
		["2026-08", 3],
		["2026-07", 3],
		["2025-11", 3],
	])("from %s to November 2026: %i", (first, count) => {
		expect(averagedMonths(first, "2026-11")).toBe(count);
	});

	test("counts across the year end", () => {
		expect(averagedMonths("2026-12", "2027-01")).toBe(1);
		expect(averagedMonths("2026-11", "2027-01")).toBe(2);
	});

	test.each([
		["no full month", [500, 500, 500], 0, null],
		["one month, the newest", [500, 900, 900], 1, 500],
		["an empty month counts", [0, 1000, 0], 2, 500],
		["three empty months", [0, 0, 0], 3, 0],
		["half away from zero, above", [9999, 0, 0], 2, 5000],
		["half away from zero, below", [-1, 0, 0], 2, -1],
		["a third rounds to the nearest", [100, 0, 0], 3, 33],
		["two thirds round up", [200, 0, 0], 3, 67],
		["more taken out than added", [-300, 100, 0], 2, -100],
	])("%s", (_label, recent, count, average) => {
		expect(monthlyAverage(recent, count)).toBe(average);
	});

	test("the created month is the profile zone's, not UTC's", () => {
		const instant = "2026-10-31T19:00:00.000Z";
		expect(createdMonth(instant, "Asia/Kolkata")).toBe("2026-11");
		expect(createdMonth(instant, "America/New_York")).toBe("2026-10");
	});
});

describe("the pace (BR-F06-33)", () => {
	const paceOf = (createdAt: string, recent: number[]) =>
		goalFigures({ ...emergency, createdAt }, money(0, 0, recent), CLOCK)
			.paceMinor;

	test.each([
		["this month", "2026-11-01T06:30:00.000Z", null],
		["last month", "2026-10-31T06:30:00.000Z", 300],
		["two months ago", "2026-09-30T06:30:00.000Z", 450],
		["three months ago", "2026-08-01T06:30:00.000Z", 600],
		["a year ago", "2025-11-01T06:30:00.000Z", 600],
	])("a Goal created %s", (_label, createdAt, pace) => {
		expect(paceOf(createdAt, [300, 600, 900])).toBe(pace);
	});

	test("a Goal created at midnight in Kolkata on 1 November has no full month", () => {
		expect(paceOf("2026-10-31T18:30:00.000Z", [300, 0, 0])).toBeNull();
		expect(paceOf("2026-10-31T18:29:59.999Z", [300, 0, 0])).toBe(300);
	});

	// A device clock up to 5 minutes fast can put a creation in next month.
	test("a Goal created next month, by a fast clock, has none either", () => {
		expect(paceOf("2026-12-01T00:00:00.000Z", [300, 300, 300])).toBeNull();
	});

	test("what was added this month never enters the pace", () => {
		const { paceMinor } = goalFigures(
			emergency,
			money(1900000, 900000, [500000, 500000, 0]),
			CLOCK,
		);
		expect(paceMinor).toBe(500000);
	});
});

describe("the month a pace leads to", () => {
	test.each([
		["no pace yet", null, 1000, null],
		["a pace of zero", 0, 1000, null],
		["a pace below zero", -100, 1000, null],
		["nothing left", 100, 0, null],
		["exactly one month", 1000, 1000, "2026-12"],
		["a unit more than one month", 1000, 1001, "2027-01"],
		["less than one month", 1000, 1, "2026-12"],
		["over the year end", 500, 1000, "2027-01"],
		["600 months", 1, 600, "2076-11"],
		["601 months", 1, 601, null],
	])("%s", (_label, pace, remaining, month) => {
		expect(projectedMonth(pace, remaining, "2026-11")).toBe(month);
	});
});

describe("this month's share (BR-F06-33)", () => {
	const shareOf = (
		targetMinor: number,
		targetDate: string | null,
		goalMoney: GoalMoney,
		state: GoalState = "active",
	) =>
		goalFigures(
			{ state, targetMinor, targetDate, createdAt: CREATED },
			goalMoney,
			CLOCK,
		).startNowMinor;

	// Section 5: 120.00 held before M, 50.00 taken out in M, target 100.00 by next month.
	test("is never more than what remains after a withdrawal", () => {
		expect(shareOf(10000, "2026-12-31", money(7000, -5000))).toBe(3000);
	});

	test("rounds up, so the plan is never short", () => {
		// 100.00 over November to January.
		expect(shareOf(10000, "2027-01-31", money(0))).toBe(3334);
	});

	test.each([
		["part of it added", 2000, 1334],
		["one unit short", 3333, 1],
		["met exactly", 3334, 0],
		["more than it added", 5000, 0],
	])("with %s this month", (_label, added, left) => {
		expect(shareOf(10000, "2027-01-31", money(added, added))).toBe(left);
	});

	// A withdrawal can be dated before the money it takes, so an earlier month may close below 0.
	test("counts a balance below zero before this month", () => {
		// 50.00 below, then 100.00 added: 150.00 over 2 months is 75.00, already met.
		expect(shareOf(10000, "2026-12-31", money(5000, 10000))).toBe(0);
		// 50.00 below, then 60.00 added: 15.00 more this month.
		expect(shareOf(10000, "2026-12-31", money(1000, 6000))).toBe(1500);
	});

	test.each<[string, number, string | null, GoalMoney, GoalState]>([
		["no date", 10000, null, money(0), "active"],
		["a date this month", 10000, "2026-11-30", money(0), "active"],
		["a date that passed", 10000, "2026-11-01", money(0), "active"],
		["the target reached", 10000, "2027-01-31", money(10000), "active"],
		["a completed Goal", 10000, "2027-01-31", money(0), "completed"],
	])("there is none with %s", (_label, target, date, goalMoney, state) => {
		expect(shareOf(target, date, goalMoney, state)).toBeNull();
	});
});

describe("the status (BR-F06-34, AC-F06-16)", () => {
	/** A Goal of 100.00 by January: 33.34 is this month's share and 50.00 the required amount. */
	const statusOf = (
		goalMoney: GoalMoney,
		changes: Partial<typeof vacation> = {},
	) =>
		goalFigures(
			{
				...vacation,
				targetMinor: 10000,
				targetDate: "2027-01-31",
				...changes,
			},
			goalMoney,
			CLOCK,
		).paceStatus;
	const NEW = "2026-11-01T06:30:00.000Z";

	test("each status, first match first", () => {
		expect(statusOf(money(10000))).toBe("reached");
		expect(statusOf(money(0), { targetDate: "2026-11-01" })).toBe("passed");
		expect(statusOf(money(0), { targetDate: "2026-11-02" })).toBe("due");
		expect(statusOf(money(3334, 3334))).toBe("onTime");
		expect(statusOf(money(0), { createdAt: NEW })).toBe("early");
		expect(statusOf(money(0, 0, [10000, 10000, 0]))).toBe("onPace");
		expect(statusOf(money(0))).toBe("behind");
		expect(statusOf(money(0, 0, [1, 1, 0]), { targetDate: null })).toBe(
			"noDate",
		);
		expect(statusOf(money(0), { targetDate: null })).toBe("idle");
	});

	test("a pace equal to the required amount is onPace, and one unit less is behind", () => {
		// 2 months: the pace is half of their sum, and 50.00 is required.
		expect(statusOf(money(0, 0, [5000, 5000, 0]))).toBe("onPace");
		expect(statusOf(money(0, 0, [5000, 4998, 0]))).toBe("behind");
	});

	test("the share met exactly is onTime, and one unit short is not", () => {
		expect(statusOf(money(3334, 3334))).toBe("onTime");
		expect(statusOf(money(3333, 3333))).toBe("behind");
		// One unit added can be the whole share.
		expect(statusOf(money(1, 1), { targetMinor: 2 })).toBe("onTime");
	});

	test("nothing added, or money taken out, is never onTime, however little remains", () => {
		expect(statusOf(money(9999, 0))).toBe("behind");
		expect(statusOf(money(9990, -5))).toBe("behind");
	});

	test("onTime comes before early for a Goal created this month", () => {
		expect(statusOf(money(5000, 5000), { createdAt: NEW })).toBe("onTime");
		expect(statusOf(money(1, 1), { createdAt: NEW })).toBe("early");
	});

	test("due, passed and reached come before early", () => {
		const early = { createdAt: NEW };
		expect(statusOf(money(10000), early)).toBe("reached");
		expect(statusOf(money(0), { ...early, targetDate: "2026-11-30" })).toBe(
			"due",
		);
		expect(statusOf(money(0), { ...early, targetDate: "2026-10-30" })).toBe(
			"passed",
		);
		expect(statusOf(money(0), { ...early, targetDate: null })).toBe("early");
	});

	test("a pace below zero is behind with a date and idle without", () => {
		const taken = money(100, 0, [-500, 0, 0]);
		expect(statusOf(taken)).toBe("behind");
		expect(statusOf(taken, { targetDate: null })).toBe("idle");
	});

	test.each(["completed", "archived"] as const)(
		"a %s Goal has no pace, month, share or status, and keeps its progress",
		(state) => {
			expect(goalFigures({ ...vacation, state }, VACATION, CLOCK)).toEqual({
				progressMinor: 500000,
				percentTenths: 167,
				remainingMinor: 2500000,
				requiredMonthlyMinor: null,
				requiredStatus: "none",
				paceMinor: null,
				projectedMonth: null,
				startNowMinor: null,
				paceStatus: null,
				addedThisMonthMinor: 0,
			});
		},
	);
});

describe("whatever the numbers", () => {
	// 5,000 Goals in five parts, so a busy machine stays inside each test's time limit. The
	// seeds are fixed, so a failure repeats.
	test.each([1, 2, 3, 4, 5])("the figures agree, for 1,000 Goals (%i)", (part) => {
		let seed = 20261102 * part;
		const random = (below: number) => {
			seed = (seed * 48271) % 2147483647;
			return seed % below;
		};
		for (let run = 0; run < 1000; run++) {
			const targetMinor = 1 + random(1_000_000_000);
			const recent = [0, 1, 2].map(() => random(400_000_000) - 200_000_000);
			const added = random(400_000_000) - 200_000_000;
			const progress = random(1_200_000_000);
			const ahead = random(400);
			const month = 1 + ((10 + ahead) % 12);
			const year = 2026 + Math.floor((10 + ahead) / 12);
			const targetDate =
				run % 5 === 0 ?
					null
				:	`${year}-${String(month).padStart(2, "0")}-28`;
			const goal = { ...vacation, targetMinor, targetDate };
			const figures = goalFigures(goal, money(progress, added, recent), CLOCK);
			const { remainingMinor: remaining, requiredMonthlyMinor: need } =
				figures;

			const whole = [
				remaining,
				need ?? 0,
				figures.paceMinor ?? 0,
				figures.startNowMinor ?? 0,
				figures.percentTenths,
			].every((value) => Number.isSafeInteger(value) && !Object.is(value, -0));
			const facts: Record<string, boolean> = {
				remaining: remaining === Math.max(0, targetMinor - progress),
				whole,
				percent: figures.percentTenths >= 1000 === progress >= targetMinor,
				projected: (figures.projectedMonth ?? "9999-12") > "2026-11",
				status: figures.paceStatus !== null,
			};
			if (figures.requiredStatus === "monthly") {
				const [required, share] = [
					need as number,
					figures.startNowMinor as number,
				];
				// Enough in the months ahead, and one unit less each month is not.
				facts["enough"] = required * ahead >= remaining;
				facts["noMore"] = (required - 1) * ahead < remaining;
				facts["shareInRange"] = share >= 0 && share <= remaining;
				// As much in each month ahead as this month then has reaches the target.
				facts["shareIsEnough"] =
					progress + share + Math.max(0, added + share) * ahead
					>= targetMinor;
			} else facts["noShare"] = figures.startNowMinor === null;
			// One assertion a Goal: thousands of small ones are what makes a test slow.
			const broken = Object.keys(facts).filter((fact) => !facts[fact]);
			expect(
				broken,
				JSON.stringify({ goal, progress, added, recent }),
			).toEqual([]);
		}
	});
});

describe("the order (BR-F06-35, AC-F06-28)", () => {
	type Item = Parameters<typeof compareGoals>[0];
	const item = (id: string, changes: Partial<Item> = {}): Item => ({
		id,
		state: "active",
		targetDate: null,
		createdAt: "2026-09-01T06:30:00.000Z",
		completedAt: null,
		archivedAt: null,
		requiredStatus: (changes.targetDate ? "monthly" : "none") as RequiredStatus,
		...changes,
	});
	const at = (day: number) => `2026-10-0${day}T00:00:00.000Z`;

	const EXPECTED = [
		item("reached-date", {
			requiredStatus: "reached",
			targetDate: "2028-01-01",
		}),
		item("reached-none", { requiredStatus: "reached" }),
		item("passed-long-ago", {
			requiredStatus: "passed",
			targetDate: "2026-01-01",
		}),
		item("passed", { requiredStatus: "passed", targetDate: "2026-10-01" }),
		item("due", { requiredStatus: "dueThisMonth", targetDate: "2026-11-30" }),
		item("near", { targetDate: "2027-03-31" }),
		item("same-date-newer", { targetDate: "2027-03-31", createdAt: at(1) }),
		item("far", { targetDate: "2030-01-01" }),
		item("no-date-a"),
		item("no-date-b"),
		item("no-date-newer", { createdAt: at(2) }),
		item("completed-late", { state: "completed", completedAt: at(5) }),
		item("completed-a", { state: "completed", completedAt: at(4) }),
		item("completed-b", { state: "completed", completedAt: at(4) }),
		item("archived-late", { state: "archived", archivedAt: at(9) }),
		item("archived-early", { state: "archived", archivedAt: at(3) }),
	];

	test("puts every kind in its place, from any starting order", () => {
		const ids = EXPECTED.map((goal) => goal.id);
		const sorted = (goals: Item[]) => goals.sort(compareGoals).map((g) => g.id);
		expect(sorted([...EXPECTED].reverse())).toEqual(ids);
		for (let shift = 1; shift < EXPECTED.length; shift++) {
			expect(
				sorted([...EXPECTED.slice(shift), ...EXPECTED.slice(0, shift)]),
			).toEqual(ids);
		}
	});

	test("compares every pair the same way from both sides, and a Goal with itself as equal", () => {
		for (const [i, a] of EXPECTED.entries())
			for (const [j, b] of EXPECTED.entries())
				expect(Math.sign(compareGoals(a, b))).toBe(Math.sign(i - j));
	});
});
