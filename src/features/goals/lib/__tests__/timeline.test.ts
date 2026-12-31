import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS as F } from "@/lib/goals/__tests__/fixtures";
import { monthsFrom } from "@/lib/budgets/months";
import type { GoalItem } from "@/lib/goals/answers";
import { axisOf } from "../axis";
import { timelineAxis, timelineRow, timelineTicks } from "../timeline";

const vacation = goalItem("vacation");
const fund = goalItem("emergencyFund");
const with$ = (item: Partial<GoalItem>, from: GoalItem = vacation): GoalItem => ({
	...from,
	...item,
});
const bare = with$({ targetDate: null, projectedMonth: null });

// BR-F06-37, D-700, AC-F06-40
describe("the axis", () => {
	test("golden: from September to the month after May 2028", () => {
		expect(timelineAxis([vacation, fund], F)).toMatchObject({
			from: "2026-09-01",
			end: "2028-06-30",
		});
	});

	test("with no date and no projected month it runs 6 months past this one", () => {
		expect(timelineAxis([bare], F).end).toBe("2027-05-31");
	});

	test.each([
		["4 months ahead", "2027-03-10", "2027-05-31"],
		["5 months ahead", "2027-04-10", "2027-05-31"],
		["6 months ahead", "2027-05-10", "2027-06-30"],
		["34 months ahead", "2029-09-10", "2029-10-31"],
		["35 months ahead", "2029-10-10", "2029-11-30"],
		["36 months ahead", "2029-11-10", "2029-11-30"],
		["10 years ahead", "2036-11-10", "2029-11-30"],
		["passed", "2026-10-10", "2027-05-31"],
	])("a date %s", (_, targetDate, end) => {
		expect(timelineAxis([with$({ targetDate }, bare)], F).end).toBe(end);
	});

	test.each([
		["a projected month past the date", "2027-03-31", "2027-09", "2027-10-31"],
		["a date past the projected month", "2027-09-30", "2027-03", "2027-10-31"],
	])("%s is the later one", (_, targetDate, projectedMonth, end) => {
		expect(timelineAxis([with$({ targetDate, projectedMonth })], F).end).toBe(
			end,
		);
	});

	test("the earliest Goal starts it, wherever it is in the order", () => {
		const old = with$({ createdAt: "2024-02-20T06:00:00.000Z" });
		expect(timelineAxis([fund, old, bare], F).from).toBe("2024-02-01");
	});

	test("the first month is the profile zone's", () => {
		const late = with$({ createdAt: "2026-08-31T20:00:00.000Z" }, bare);
		expect(timelineAxis([late], F).from).toBe("2026-09-01");
		expect(timelineAxis([late], { ...F, timezone: "UTC" }).from).toBe(
			"2026-08-01",
		);
	});

	test("a Goal newer than the page's day does not start it after today", () => {
		const next = with$({ createdAt: "2026-12-01T06:00:00.000Z" }, bare);
		expect(timelineAxis([next], F).from).toBe("2026-11-01");
	});
});

describe("the months named along it", () => {
	const axis = timelineAxis([bare], F);
	const labels = (width: number, on = axis) =>
		timelineTicks(on, width, F).map(({ label }) => label);

	test("every month when there is room, the first of a year with its year", () => {
		expect(labels(600)).toEqual([
			"Sept 2026",
			"Oct",
			"Nov",
			"Dec",
			"Jan 2027",
			"Feb",
			"Mar",
			"Apr",
			"May",
		]);
	});

	test("fewer as the room shrinks", () => {
		// 9 months at 62 pixels each is 558.
		expect(labels(558)).toHaveLength(9);
		expect(labels(557)).toEqual(["Sept 2026", "Nov", "Jan 2027", "Mar", "May"]);
		expect(labels(280)).toEqual(["Sept 2026", "Nov", "Jan 2027", "Mar"]);
		expect(labels(200)).toEqual(["Sept 2026", "Dec", "Mar 2027"]);
	});

	test("each stands at the first day of its month", () => {
		for (const { month, at } of timelineTicks(axis, 600, F))
			expect(at).toBe(axis.place(`${month}-01`));
		expect(timelineTicks(axis, 600, F)[0]!.at).toBe(0);
	});

	test.each([100, 260, 480, 1200])(
		"never closer than their text, on a long axis %i pixels wide",
		(width) => {
			const long = axisOf("2010-01-01", "2029-11-30");
			const ticks = timelineTicks(long, width, F);
			expect(ticks.length).toBeGreaterThan(0);
			for (const [index, { at }] of ticks.entries()) {
				const next = ticks[index + 1]?.at ?? 1;
				if (index > 0 || ticks.length > 1)
					expect((next - at) * width).toBeGreaterThanOrEqual(50);
			}
		},
	);

	test.each([
		[14818, 1],
		[7409, 2],
		[4940, 3],
		[3705, 4],
		[2470, 6],
		[1235, 12],
		[618, 24],
		[412, 36],
		[247, 60],
		[124, 120],
		// Too narrow for any: as few as there are.
		[110, 120],
	])("20 years in %i pixels: a name every %i months", (width, step) => {
		const long = axisOf("2010-01-01", "2029-11-30");
		const [first, second] = timelineTicks(long, width, F);
		expect(monthsFrom(first!.month, second!.month)).toBe(step);
	});

	test("the last one needs 52 pixels up to the edge, and one less leaves it out", () => {
		const places: Record<string, number> = {
			"2026-09-01": 0,
			"2026-10-01": 0.5,
			"2026-11-01": 0.75,
		};
		const on = {
			from: "2026-09-01",
			end: "2026-11-30",
			place: (day: string) => places[day]!,
		};
		expect(labels(208, on)).toEqual(["Sept 2026", "Oct", "Nov"]);
		expect(labels(207, on)).toEqual(["Sept 2026", "Oct"]);
	});

	test("no room at all still names the first month", () => {
		expect(labels(0)).toEqual(["Sept 2026"]);
	});
});

describe("a row (BR-F06-37)", () => {
	const axis = timelineAxis([vacation, fund], F);
	const row = (goal: GoalItem, on = axis) => timelineRow(goal, on, F);

	test("golden Vacation", () => {
		const { name, toGo, bar, dots, date, note } = row(vacation);
		expect(name).toBe(
			"Vacation, ₹25,000.00 to go. Behind. At your pace, about Sept 2027, 6 months late. Your date: 31 Mar 2027.",
		);
		expect(toGo).toBe("₹25,000.00 to go");
		expect(bar).toEqual({
			from: axis.place("2026-09-01"),
			to: axis.place("2026-11-02"),
		});
		expect(dots).toEqual({ to: axis.place("2027-09-30"), isOff: false });
		expect(date).toEqual({
			at: axis.place("2027-03-31"),
			text: "31 Mar 2027",
			isOff: false,
			isPast: false,
		});
		expect(note).toEqual({
			at: axis.place("2027-09-30"),
			text: "Sept 2027 at your pace, 6 months late",
		});
	});

	test("golden Emergency fund has no date", () => {
		const { name, date, note } = row(fund);
		expect(name).toBe(
			"Emergency fund, ₹90,000.00 to go. At your pace, about May 2028.",
		);
		expect(date).toBeNull();
		expect(note.text).toBe("May 2028 at your pace");
	});

	test.each([
		["2027-03", "Mar 2027 at your pace"],
		["2027-04", "Apr 2027 at your pace, 1 month late"],
		["2027-05", "May 2027 at your pace, 2 months late"],
		["2027-01", "Jan 2027 at your pace"],
	])("a March date and a projected month of %s: %s", (projectedMonth, text) => {
		expect(row(with$({ projectedMonth })).note.text).toBe(text);
	});

	test("without a projected month its status stands beside today", () => {
		const idle = goalItem("emergencyFund", {
			money: { recentMonthsMinor: [0, 0, 0] },
		});
		const { dots, note } = row(idle);
		expect(dots).toBeNull();
		expect(note).toEqual({
			at: axis.place(F.today),
			text: "Nothing added in the last 2 full months.",
		});
	});

	test("over 50 years says so", () => {
		const slow = goalItem("emergencyFund", {
			money: { recentMonthsMinor: [100, 100, 0] },
		});
		expect(row(slow).note.text).toBe("At your pace, over 50 years.");
	});

	test("locked, it says so although it has a projected month", () => {
		const { dots, note, name } = row(with$({ locked: true }));
		expect(dots).not.toBeNull();
		expect(note.text).toBe("Locked. Its Transactions can't change.");
		expect(name).toBe(
			"Vacation, ₹25,000.00 to go. Locked. Its Transactions can't change. Your date: 31 Mar 2027.",
		);
	});

	test("due this month and passed say so", () => {
		const due = goalItem("vacation", { record: { targetDate: "2026-11-30" } });
		expect(row(due).note.text).toBe("Due this month. ₹25,000.00 by 30 Nov.");
		const passed = goalItem("vacation", {
			record: { targetDate: "2026-10-20" },
		});
		expect(row(passed).note.text).toBe("Target date passed. ₹25,000.00 to go.");
		expect(row(passed).date).toEqual({
			at: axis.place("2026-10-20"),
			text: "20 Oct",
			isOff: false,
			isPast: true,
		});
	});

	test.each([
		["2026-11-01", true],
		["2026-11-02", false],
		["2026-11-03", false],
	])("a date of %s is past: %s", (targetDate, isPast) => {
		expect(row(with$({ targetDate })).date?.isPast).toBe(isPast);
	});

	test("reached: said once in its name", () => {
		const reached = row(
			goalItem("vacation", { money: { progressMinor: 3360000 } }),
		);
		expect(reached.toGo).toBe("Target reached");
		expect(reached.note.text).toBe("Target reached. Over target by ₹3,600.00.");
		expect(reached.name).toBe(
			"Vacation, Target reached. Over target by ₹3,600.00. Your date: 31 Mar 2027.",
		);
	});

	test("one paisa left is not reached", () => {
		expect(row(with$({ remainingMinor: 1 })).toGo).toBe("₹0.01 to go");
	});

	test("reached exactly, and reached but locked", () => {
		const exact = goalItem("emergencyFund", {
			money: { progressMinor: 10000000 },
		});
		expect(row(exact).name).toBe("Emergency fund, Target reached.");
		expect(row(with$({ locked: true }, exact)).name).toBe(
			"Emergency fund, Target reached. Locked. Its Transactions can't change.",
		);
	});

	test("past the axis: dots to the edge, and the date alone there", () => {
		const far = with$({ targetDate: "2036-11-30", projectedMonth: "2034-01" });
		const on = timelineAxis([far], F);
		const { dots, date, note } = row(far, on);
		expect(dots).toEqual({ to: 1, isOff: true });
		expect(date).toEqual({
			at: 1,
			text: "30 Nov 2036",
			isOff: true,
			isPast: false,
		});
		expect(note).toEqual({ at: 1, text: "Jan 2034 at your pace" });
	});

	test("the axis' own last day is still on it", () => {
		const last = with$({ targetDate: "2029-11-30", projectedMonth: "2029-11" });
		const { dots, date } = row(last, timelineAxis([last], F));
		expect(dots).toEqual({ to: 1, isOff: false });
		expect(date?.isOff).toBe(false);
	});

	test("created today, its bar has no length of its own", () => {
		const fresh = with$({ createdAt: "2026-11-02T06:00:00.000Z" });
		const { bar } = row(fresh);
		expect(bar.from).toBe(bar.to);
	});

	test("the bar starts on the profile zone's day", () => {
		const late = with$({ createdAt: "2026-09-09T20:00:00.000Z" });
		expect(row(late).bar.from).toBe(axis.place("2026-09-10"));
	});
});
