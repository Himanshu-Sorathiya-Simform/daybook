import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { goalPlan, keysHint } from "../plan";

const f = GOLDEN_FORMATS;
/** The box as it reads. */
const text = (goal: GoalItem, limit: number | null = 3, formats = f) => {
	const plan = goalPlan(goal, formats, limit);
	return plan && `${plan.lead} ${plan.rest}`.trim();
};
const vacation = (options: Parameters<typeof goalItem>[1] = {}) =>
	text(goalItem("vacation", options));
const emergency = (options: Parameters<typeof goalItem>[1] = {}) =>
	text(goalItem("emergencyFund", options));

describe("a Goal with a date ahead (BR-F06-23)", () => {
	test("golden Vacation is behind", () => {
		expect(vacation()).toBe(
			"You're adding about ₹2,500.00 a month. March needs ₹6,250.00 a month from December, or ₹5,000.00 if you also add in November.",
		);
	});

	test("on pace reads the same way", () => {
		expect(
			vacation({ money: { recentMonthsMinor: [700000, 700000, 0] } }),
		).toMatch(
			/^You're adding about ₹7,000\.00 a month\. March needs ₹6,250\.00/,
		);
	});

	test("too new for a pace", () => {
		expect(
			vacation({ record: { createdAt: "2026-11-01T06:00:00.000Z" } }),
		).toMatch(/^Too early for a pace\. March needs ₹6,250\.00 a month/);
	});

	test.each([
		[[0, 0, 0], "Nothing added in the last 2 full months."],
		[[-100000, 0, 0], "More taken out than added in the last 2 full months."],
	])("a pace of zero or less, %j, says so", (recentMonthsMinor, expected) => {
		const plan = vacation({ money: { recentMonthsMinor } });
		expect(plan).toBe(
			`${expected} March needs ₹6,250.00 a month from December, or ₹5,000.00 if you also add in November.`,
		);
	});

	test("this month's share is left out once this month has it", () => {
		const goal = goalItem("vacation", { item: { startNowMinor: 0 } });
		expect(text(goal)).toMatch(/ a month from December\.$/);
	});

	test("a share of one paisa is still named", () => {
		const goal = goalItem("vacation", { item: { startNowMinor: 1 } });
		expect(text(goal)).toMatch(/, or ₹0\.01 if you also add in November\.$/);
	});

	test("a target a year or more away has its year", () => {
		expect(vacation({ record: { targetDate: "2028-03-31" } })).toContain(
			"March 2028 needs ",
		);
	});

	test("in December the next month is January", () => {
		const today = "2026-12-29";
		const goal = goalItem("vacation", { today });
		expect(text(goal, 3, { ...f, today })).toMatch(
			/a month from January, or .* if you also add in December\.$/,
		);
	});

	test("on time says what went in and what to keep adding", () => {
		expect(
			vacation({
				money: { progressMinor: 1000000, addedThisMonthMinor: 500000 },
			}),
		).toBe(
			"On time this month. You've added ₹5,000.00. Keep adding ₹5,000.00 a month to make March.",
		);
	});
});

describe("the other active Goals", () => {
	test("golden Emergency fund has a pace and no date", () => {
		expect(emergency()).toBe(
			"You're adding about ₹5,000.00 a month. At your pace, about May 2028.",
		);
	});

	test("a pace that takes over 50 years", () => {
		expect(
			emergency({
				money: { recentMonthsMinor: [2, 0, 0] },
				record: { targetMinor: 999999999999 },
			}),
		).toBe("You're adding about ₹0.01 a month. At your pace, over 50 years.");
	});

	test("idle, and too new, without a date", () => {
		expect(emergency({ money: { recentMonthsMinor: [0, 0, 0] } })).toBe(
			"Nothing added in the last 2 full months.",
		);
		expect(
			emergency({ record: { createdAt: "2026-11-01T06:00:00.000Z" } }),
		).toBe("Your pace shows after a full month.");
	});

	test("due this month, and passed", () => {
		expect(vacation({ record: { targetDate: "2026-11-30" } })).toBe(
			"Due this month. ₹25,000.00 by 30 Nov.",
		);
		expect(vacation({ record: { targetDate: "2026-11-01" } })).toBe(
			"Target date passed. ₹25,000.00 to go.",
		);
	});

	test("one that reached its target has no plan: its own line says it", () => {
		expect(vacation({ money: { progressMinor: 3000000 } })).toBeNull();
	});
});

describe("a locked Goal (BR-F06-14)", () => {
	const locked = (progressMinor = 500000) =>
		goalItem("vacation", { item: { locked: true }, money: { progressMinor } });

	test.each([
		[3, "one of your 3 editable Goals"],
		[1, "your editable Goal"],
		[null, "one of your editable Goals"],
	])("with a limit of %s", (limit, choice) => {
		expect(text(locked(), limit)).toBe(
			`Vacation is locked. Upgrade, or choose it as ${choice}. You can still archive it and get its money back.`,
		);
	});

	test("the lock comes before a reached target", () => {
		expect(text(locked(3000000))).toMatch(/^Vacation is locked\./);
	});
});

describe("an ended Goal", () => {
	const completed = (progressMinor: number, completedMinor: number | null) =>
		vacation({
			record: {
				state: "completed",
				completedAt: "2027-03-28T06:00:00.000Z",
				completedMinor,
			},
			money: { progressMinor },
		});
	const archived = (progressMinor: number) =>
		vacation({
			record: { state: "archived", archivedAt: "2026-07-04T19:00:00.000Z" },
			money: { progressMinor },
		});

	test("completed, with money and without", () => {
		expect(completed(3000000, 3000000)).toBe(
			"Completed 28 Mar 2027 with ₹30,000.00. ₹30,000.00 is still in it. Take it out when you spend it.",
		);
		expect(completed(0, 3360000)).toBe(
			"Completed 28 Mar 2027 with ₹33,600.00. Nothing is left in it.",
		);
	});

	test("one paisa is still money left in it", () => {
		expect(completed(1, 3000000)).toContain("₹0.01 is still in it.");
		expect(archived(1)).toContain("₹0.01 is still set aside in it.");
	});

	test("a missing day is left out, never shown as 1970", () => {
		const ended = (state: "completed" | "archived") =>
			vacation({ record: { state }, money: { progressMinor: 0 } });
		expect(ended("completed")).toBe(
			"Completed with ₹30,000.00. Nothing is left in it.",
		);
		expect(ended("archived")).toBe("Archived. Nothing is left in it.");
	});

	test("archived, with money and without, on the profile zone's day", () => {
		expect(archived(500000)).toBe(
			"Archived 5 Jul 2026. ₹5,000.00 is still set aside in it.",
		);
		expect(archived(0)).toBe("Archived 5 Jul 2026. Nothing is left in it.");
	});
});

describe("the button under the plan (BR-F06-23, D-707)", () => {
	const action = (
		name: "vacation" | "emergencyFund",
		options: Parameters<typeof goalItem>[1] = {},
	) => goalPlan(goalItem(name, options), f, 3)?.action;

	test.each<[string, ReturnType<typeof action>, string | null]>([
		["behind", action("vacation"), "changeDate"],
		[
			"on pace",
			action("vacation", {
				money: { recentMonthsMinor: [700000, 700000, 0] },
			}),
			null,
		],
		[
			"on time",
			action("vacation", {
				money: { progressMinor: 1000000, addedThisMonthMinor: 500000 },
			}),
			null,
		],
		[
			"too new, with a date",
			action("vacation", {
				record: { createdAt: "2026-11-01T06:00:00.000Z" },
			}),
			null,
		],
		[
			"too new, without one",
			action("emergencyFund", {
				record: { createdAt: "2026-11-01T06:00:00.000Z" },
			}),
			null,
		],
		["no date", action("emergencyFund"), "setDate"],
		[
			"idle",
			action("emergencyFund", { money: { recentMonthsMinor: [0, 0, 0] } }),
			"setDate",
		],
		[
			"due this month",
			action("vacation", { record: { targetDate: "2026-11-30" } }),
			null,
		],
		[
			"passed",
			action("vacation", { record: { targetDate: "2026-11-01" } }),
			"newDate",
		],
		// A locked Goal can't be edited, but it can be chosen (BR-F06-14).
		["locked", action("vacation", { item: { locked: true } }), "chooseGoals"],
		[
			"locked with no date",
			action("emergencyFund", { item: { locked: true } }),
			"chooseGoals",
		],
		// An ended one can't be edited either.
		[
			"completed",
			action("vacation", {
				record: {
					state: "completed",
					completedAt: "2026-10-20T06:00:00.000Z",
					completedMinor: 1,
				},
			}),
			null,
		],
		[
			"archived",
			action("vacation", {
				record: {
					state: "archived",
					archivedAt: "2026-10-20T06:00:00.000Z",
				},
			}),
			null,
		],
	])("%s", (_name, got, expected) => {
		expect(got).toBe(expected);
	});
});

test("the hint names only the keys that act (BR-F06-23, step 10)", () => {
	expect(keysHint({ state: "active", locked: false, progressMinor: 1 })).toBe(
		"A to add money · T to take money out · E to edit · Delete to delete · Esc to close",
	);
	expect(keysHint({ state: "active", locked: false, progressMinor: 0 })).toBe(
		"A to add money · E to edit · Delete to delete · Esc to close",
	);
	for (const goal of [
		{ state: "active", locked: true, progressMinor: 1 },
		{ state: "completed", locked: false, progressMinor: 0 },
		{ state: "archived", locked: false, progressMinor: 0 },
	] as const)
		expect(keysHint(goal)).toBe("Delete to delete · Esc to close");
	for (const state of ["completed", "archived"] as const)
		expect(keysHint({ state, locked: false, progressMinor: 1 })).toBe(
			"T to take money out · Delete to delete · Esc to close",
		);
});
