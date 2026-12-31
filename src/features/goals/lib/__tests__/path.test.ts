import { describe, expect, test } from "vitest";

import {
	goalItem,
	GOLDEN_FORMATS as F,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import {
	chartAhead,
	chartKey,
	chartLabel,
	chartTitle,
	progressPath,
	progressRows,
} from "../path";
import { moved } from "./transactions";

const TODAY = F.today;
const vacation = goalItem("vacation");
const fund = goalItem("emergencyFund");
const VACATION_ROWS = [
	moved(3, "2026-10-15", 300000),
	moved(2, "2026-10-02", -100000),
	moved(1, "2026-09-20", 300000),
];
const with$ = (item: Partial<GoalItem>, from: GoalItem = vacation): GoalItem => ({
	...from,
	...item,
});
const label = (goal: GoalItem) => chartLabel(chartKey(goal, F));

test("the golden day the tests stand on", () => {
	expect(TODAY).toBe("2026-11-02");
	expect(GOLDEN_GOAL_LIST.items).toEqual([vacation, fund]);
});

// BR-F06-38, D-700, AC-F06-40, AC-F06-43
describe("where the chart ends", () => {
	test("golden Vacation: its target date, with the pace short of the target", () => {
		// ₹5,000.00 and 5 months, December to April's eve, at ₹2,500.00 make ₹15,000.00.
		expect(chartAhead(vacation, TODAY)).toEqual({
			end: "2027-03-31",
			date: "2027-03-31",
			pace: { on: "2027-03-31", minor: 1500000, reachedIn: null },
		});
	});

	test("golden Emergency fund: the end of its projected month", () => {
		expect(chartAhead(fund, TODAY)).toEqual({
			end: "2028-05-31",
			date: null,
			pace: { on: "2028-05-31", minor: 10000000, reachedIn: "2028-05" },
		});
	});

	test.each([
		["59 months away", "2031-10", "2031-10-31"],
		["60 months away", "2031-11", "2031-11-30"],
		["61 months away", "2031-12", TODAY],
		["none", null, TODAY],
		["a leap February", "2028-02", "2028-02-29"],
	])("without a date, a projected month %s", (_, projectedMonth, end) => {
		const ahead = chartAhead(with$({ projectedMonth }, fund), TODAY);
		expect(ahead.end).toBe(end);
		expect(ahead.pace === null).toBe(end === TODAY);
	});

	test.each([
		["yesterday", "2026-11-01"],
		["today", "2026-11-02"],
	])("a target date of %s is not ahead: the pace leads", (_, targetDate) => {
		expect(chartAhead(with$({ targetDate }), TODAY)).toEqual({
			end: "2027-09-30",
			date: null,
			pace: { on: "2027-09-30", minor: 3000000, reachedIn: "2027-09" },
		});
	});

	test("tomorrow is ahead, and leaves no month for the pace", () => {
		expect(chartAhead(with$({ targetDate: "2026-11-03" }), TODAY)).toEqual({
			end: "2026-11-03",
			date: "2026-11-03",
			pace: null,
		});
	});

	test("the first of next month is one month of the pace", () => {
		expect(chartAhead(with$({ targetDate: "2026-12-01" }), TODAY).pace).toEqual({
			on: "2026-12-01",
			minor: 750000,
			reachedIn: null,
		});
	});

	test("a date 30 years out is where it ends, however far", () => {
		const far = with$({ targetDate: "2056-11-30", projectedMonth: null });
		expect(chartAhead(far, TODAY).end).toBe("2056-11-30");
		// The pace never passes the target.
		expect(chartAhead(far, TODAY).pace?.minor).toBe(3000000);
	});

	test("a pace that gets there in an earlier month stops there", () => {
		expect(chartAhead(with$({ projectedMonth: "2027-02" }), TODAY).pace).toEqual(
			{ on: "2027-02-28", minor: 3000000, reachedIn: "2027-02" },
		);
	});

	test("in the target's own month it runs to the date", () => {
		const same = with$({
			targetDate: "2027-03-15",
			projectedMonth: "2027-03",
			paceMinor: 700000,
		});
		expect(chartAhead(same, TODAY).pace).toEqual({
			on: "2027-03-15",
			minor: 3000000,
			reachedIn: null,
		});
	});

	test.each([
		["none yet", null, null],
		["zero", 0, 500000],
		["below zero", -200000, 500000],
	])("a pace of %s with a date", (_, paceMinor, minor) => {
		const goal = with$({ paceMinor, projectedMonth: null });
		expect(chartAhead(goal, TODAY).pace?.minor ?? null).toBe(minor);
		expect(chartAhead(goal, TODAY).date).toBe("2027-03-31");
	});

	test.each([
		["completed", with$({ state: "completed" })],
		["archived", with$({ state: "archived" })],
		["at its target", with$({ remainingMinor: 0 })],
	])("a Goal %s has nothing ahead, whatever its date", (_, goal) => {
		expect(chartAhead(goal, TODAY)).toEqual({
			end: TODAY,
			date: null,
			pace: null,
		});
	});

	test("one paisa short of its target still has its date ahead", () => {
		expect(chartAhead(with$({ remainingMinor: 1 }), TODAY).date).toBe(
			"2027-03-31",
		);
	});
});

describe("the title and the key (BR-F06-38)", () => {
	test("golden Vacation", () => {
		expect(chartTitle(vacation, F)).toBe("On the way to 31 Mar 2027");
		expect(chartKey(vacation, F)).toEqual({
			saved: "Saved so far, ₹5,000.00",
			takes: "What it takes, ₹30,000.00 by 31 Mar 2027",
			pace: "At your pace, ₹15,000.00 by then",
		});
		expect(label(vacation)).toBe(
			"Saved so far, ₹5,000.00. What it takes, ₹30,000.00 by 31 Mar 2027. At your pace, ₹15,000.00 by then.",
		);
	});

	test("golden Emergency fund", () => {
		expect(chartTitle(fund, F)).toBe("So far");
		expect(label(fund)).toBe(
			"Saved so far, ₹10,000.00. At your pace, reached about May 2028.",
		);
	});

	test("reached before its date", () => {
		expect(chartKey(with$({ projectedMonth: "2027-02" }), F).pace).toBe(
			"At your pace, reached in Feb 2027",
		);
	});

	test("a date this month has no pace, and no year", () => {
		expect(label(with$({ targetDate: "2026-11-30" }))).toBe(
			"Saved so far, ₹5,000.00. What it takes, ₹30,000.00 by 30 Nov.",
		);
	});

	test("beyond 60 months without a date the pace is not named", () => {
		expect(label(with$({ projectedMonth: "2031-12" }, fund))).toBe(
			"Saved so far, ₹10,000.00.",
		);
	});

	test.each([
		["completed", "How it went"],
		["archived", "How it went"],
		["active", "On the way to 31 Mar 2027"],
	] as const)("a %s Goal: %s", (state, title) => {
		expect(chartTitle(with$({ state }), F)).toBe(title);
	});

	test("follows the profile's formats", () => {
		const us = { ...F, dateLocale: "en-US", numberLocale: "en-US" };
		expect(chartTitle(vacation, us)).toBe("On the way to Mar 31, 2027");
		expect(chartKey(vacation, us).takes).toBe(
			"What it takes, ₹30,000.00 by Mar 31, 2027",
		);
	});
});

describe("the plot", () => {
	/** The day a share of the width stands for, from an axis' first day and its length. */
	const day = (x: number, length: number) => Math.round(x * length);

	test("golden Vacation, from the month it was created in to its date", () => {
		const path = progressPath(vacation, VACATION_ROWS, F);
		// 1 September to 31 March is 211 days.
		expect(path.steps.map(({ x }) => day(x, 211))).toEqual([19, 31, 44]);
		expect(day(path.now.x, 211)).toBe(62);
		expect(path.fromText).toBe("Sept 2026");
		expect(path.endText).toBe("31 Mar 2027");
		expect(path.takes?.x).toBe(1);
		expect(path.pace?.x).toBe(1);
		expect(path.hasAhead).toBe(true);
	});

	test("heights are shares of the target, with room above it", () => {
		const path = progressPath(vacation, VACATION_ROWS, F);
		const height = (y: number) =>
			((path.zero - y) / (path.zero - path.top)) * 30;
		expect(path.zero).toBe(1);
		expect(path.top).toBeCloseTo(1 - 1 / 1.1, 10);
		// ₹3,000.00, then ₹2,000.00, then ₹5,000.00, of ₹30,000.00.
		expect(path.steps.map(({ y }) => Math.round(height(y)))).toEqual([3, 2, 5]);
		expect(height(path.now.y)).toBeCloseTo(5, 10);
		expect(height(path.pace!.y)).toBeCloseTo(15, 10);
		expect(height(path.takes!.y)).toBeCloseTo(30, 10);
		expect(path.target).toEqual(path.takes);
	});

	test("the order the rows come in does not matter, and they are left as they were", () => {
		const forward = [...VACATION_ROWS].reverse();
		const kept = [...VACATION_ROWS];
		expect(progressPath(vacation, forward, F)).toEqual(
			progressPath(vacation, VACATION_ROWS, F),
		);
		expect(VACATION_ROWS).toEqual(kept);
	});

	test("a day with several changes is one step, to what was saved at its end", () => {
		const path = progressPath(
			with$({ progressMinor: 600000 }),
			[
				moved(1, "2026-10-01", 500000),
				moved(2, "2026-10-01", -200000),
				moved(3, "2026-10-01", 300000),
			],
			F,
		);
		expect(path.steps).toHaveLength(1);
		expect(path.steps[0]!.y).toBe(path.now.y);
	});

	test("starts with a first Transaction dated before the Goal", () => {
		const path = progressPath(
			vacation,
			[...VACATION_ROWS, moved(9, "2026-06-30", 1000)],
			F,
		);
		expect(path.fromText).toBe("Jun 2026");
		expect(day(path.steps[0]!.x, 303)).toBe(29);
	});

	test("starts with it when it is the only one", () => {
		const path = progressPath(vacation, [moved(1, "2026-06-30", 500000)], F);
		expect(path.fromText).toBe("Jun 2026");
	});

	test("a first Transaction later than the Goal does not move the start", () => {
		const path = progressPath(vacation, [moved(1, "2026-10-15", 500000)], F);
		expect(path.fromText).toBe("Sept 2026");
	});

	test("the first month is the profile zone's", () => {
		const late = with$({ createdAt: "2026-09-30T20:00:00.000Z" });
		expect(progressPath(late, [], F).fromText).toBe("Oct 2026");
		expect(progressPath(late, [], { ...F, timezone: "UTC" }).fromText).toBe(
			"Sept 2026",
		);
	});

	test("without a date the end is a month, not a day", () => {
		const path = progressPath(fund, [], F);
		expect(path.endText).toBe("May 2028");
		expect(path.takes).toBeNull();
		expect(path.pace).toEqual(path.target);
	});

	test("with nothing ahead it ends today: no mark for today, no target", () => {
		const path = progressPath(with$({ projectedMonth: null }, fund), [], F);
		expect(path).toMatchObject({
			endText: "Today",
			hasAhead: false,
			takes: null,
			pace: null,
			target: null,
		});
		expect(path.now.x).toBe(1);
	});

	test("over its target, the most it held is the top", () => {
		const path = progressPath(
			with$({ progressMinor: 3360000, remainingMinor: 0 }),
			[moved(1, "2026-10-01", 4000000), moved(2, "2026-10-09", -640000)],
			F,
		);
		expect(path.steps[0]!.y).toBeCloseTo(path.top, 10);
		expect(path.now.y).toBeGreaterThan(path.top);
	});

	test("an ended Goal is scaled to what it held, not to its target", () => {
		const rows = [moved(1, "2026-10-01", 500000)];
		const archived = progressPath(with$({ state: "archived" }), rows, F);
		expect(archived.steps[0]!.y).toBeCloseTo(archived.top, 10);
		const completed = progressPath(
			with$({ state: "completed", completedMinor: 1000000 }),
			rows,
			F,
		);
		expect(completed.steps[0]!.y).toBeGreaterThan(completed.top);
	});

	test("one paisa in an ended Goal still reaches the top", () => {
		const path = progressPath(
			with$({ state: "archived", completedMinor: null, progressMinor: 1 }),
			[moved(1, "2026-10-01", 1)],
			F,
		);
		expect(path.now.y).toBeCloseTo(path.top, 10);
		expect(path.top).toBeCloseTo(1 - 1 / 1.1, 10);
	});

	test("emptied after it was completed, it ends on zero", () => {
		const path = progressPath(
			with$({
				state: "completed",
				completedMinor: 500000,
				progressMinor: 0,
			}),
			[moved(1, "2026-10-01", 500000), moved(2, "2026-10-20", -500000)],
			F,
		);
		expect(path.now.y).toBe(path.zero);
	});

	test("a day below zero is drawn below the zero line, inside the plot", () => {
		const path = progressPath(
			vacation,
			[moved(1, "2026-10-01", -100000), moved(2, "2026-10-05", 600000)],
			F,
		);
		// From −₹1,000.00 at the bottom to ₹30,000.00 under the room above it.
		expect(path.steps[0]!.y).toBe(1);
		expect(path.zero).toBeCloseTo(1 - 1 / (31 * 1.1), 10);
		expect(path.top).toBeCloseTo(1 - 1 / 1.1, 10);
	});

	test("every place is a number inside the plot, with nothing saved on day one", () => {
		const path = progressPath(
			with$({
				createdAt: "2026-11-01T06:00:00.000Z",
				progressMinor: 0,
				targetMinor: 1,
				remainingMinor: 1,
				targetDate: null,
				projectedMonth: null,
			}),
			[],
			{ ...F, today: "2026-11-01" },
		);
		for (const place of [path.now.x, path.now.y, path.zero, path.top]) {
			expect(place).toBeGreaterThanOrEqual(0);
			expect(place).toBeLessThanOrEqual(1);
		}
	});

	test("a Transaction dated after a page left open since yesterday stays inside", () => {
		const path = progressPath(
			with$({ projectedMonth: null }, fund),
			[moved(1, "2026-11-03", 1000000)],
			F,
		);
		expect(path.steps[0]!.x).toBe(1);
	});

	test("an archived Goal with nothing ever in it has no height to divide by", () => {
		const path = progressPath(
			with$({ state: "archived", progressMinor: 0 }),
			[],
			F,
		);
		expect(path.now.y).toBe(path.zero);
		expect(Number.isFinite(path.top)).toBe(true);
	});
});

describe("View as table (NFR-5, BR-F06-38)", () => {
	const cells = (rows: Parameters<typeof progressRows>[0]) =>
		progressRows(rows, F).map(({ head, cells: each }) => [head, ...each]);

	test("golden Vacation, newest first", () => {
		expect(cells(VACATION_ROWS)).toEqual([
			["Oct 2026", "₹3,000.00", "₹1,000.00", "₹5,000.00"],
			["Sept 2026", "₹3,000.00", "—", "₹3,000.00"],
		]);
	});

	test("a month with only money out, and one that ends on zero", () => {
		expect(
			cells([moved(1, "2026-08-10", 200000), moved(2, "2026-10-10", -200000)]),
		).toEqual([
			["Oct 2026", "—", "₹2,000.00", "₹0.00"],
			["Aug 2026", "₹2,000.00", "—", "₹2,000.00"],
		]);
	});

	test("the same month in two years is two rows, each with its own key", () => {
		const rows = progressRows(
			[moved(1, "2025-10-10", 100), moved(2, "2026-10-10", 200)],
			F,
		);
		expect(rows.map(({ key }) => key)).toEqual(["2026-10", "2025-10"]);
	});

	test("nothing gives no rows", () => {
		expect(cells([])).toEqual([]);
	});
});
