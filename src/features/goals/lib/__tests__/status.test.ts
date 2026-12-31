import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import type { PaceStatus } from "@/lib/goals/model";
import {
	goalStatus,
	latenessText,
	nothingAddedText,
	overTargetText,
	STATUS_ACTION_LABELS,
} from "../status";

const f = GOLDEN_FORMATS;

/** The whole sentence, as it reads on the page. */
const read = (goal: GoalItem, formats = f) => {
	const status = goalStatus(goal, formats);
	return status && [status.lead, status.rest].filter(Boolean).join(" ");
};

type Changes = NonNullable<Parameters<typeof goalItem>[1]>;
const vacation = (changes: Changes = {}) => goalItem("vacation", changes);
const fund = (changes: Changes = {}) => goalItem("emergencyFund", changes);

describe("goalStatus (BR-F06-34)", () => {
	test("golden Vacation is behind, 6 months late", () => {
		expect(goalStatus(vacation(), f)).toEqual({
			lead: "Behind.",
			rest: "At your pace, about Sept 2027, 6 months late.",
			action: null,
		});
	});

	test("golden Emergency fund, with no date, says where its pace leads", () => {
		expect(goalStatus(fund(), f)).toEqual({
			lead: "",
			rest: "At your pace, about May 2028.",
			action: null,
		});
	});

	test("reached exactly says only that, with Mark as completed", () => {
		const goal = vacation({ money: { progressMinor: 3000000 } });
		expect(goalStatus(goal, f)).toEqual({
			lead: "Target reached.",
			rest: "",
			action: "complete",
		});
		expect(STATUS_ACTION_LABELS.complete).toBe("Mark as completed");
	});

	test("reached and over says by how much (BR-F06-18)", () => {
		const goal = vacation({ money: { progressMinor: 3360000 } });
		expect(read(goal)).toBe("Target reached. Over target by ₹3,600.00.");
	});

	test("a reached Goal whose date also passed is reached, not passed", () => {
		const goal = vacation({
			record: { targetDate: "2026-10-01" },
			money: { progressMinor: 3000000 },
		});
		expect(goalStatus(goal, f)?.action).toBe("complete");
	});

	test("one paisa short is not reached", () => {
		const goal = fund({ money: { progressMinor: 9999999 } });
		expect(read(goal)).toBe("At your pace, about Dec 2026.");
	});

	test("a passed date says what is left, with Choose a new date", () => {
		const goal = vacation({
			record: { targetDate: "2026-11-01", targetMinor: 2000000 },
		});
		expect(goalStatus(goal, f)).toEqual({
			lead: "Target date passed.",
			rest: "₹15,000.00 to go.",
			action: "newDate",
		});
		expect(STATUS_ACTION_LABELS.newDate).toBe("Choose a new date");
	});

	test.each([
		["2026-11-30", "Due this month. ₹4,000.00 by 30 Nov."],
		["2026-11-02", "Due this month. ₹4,000.00 by 2 Nov."],
	])("due by %s", (targetDate, expected) => {
		const goal = vacation({ record: { targetDate, targetMinor: 900000 } });
		expect(read(goal)).toBe(expected);
	});

	// F06 section 5: 5,000.00 added on 2 November.
	test("on time once this month's share is in", () => {
		const goal = vacation({
			money: { progressMinor: 1000000, addedThisMonthMinor: 500000 },
		});
		expect(read(goal)).toBe(
			"On time this month. Keep adding ₹5,000.00 a month to make March.",
		);
	});

	test("one paisa less than the share is not on time", () => {
		const goal = vacation({
			money: { progressMinor: 999999, addedThisMonthMinor: 499999 },
		});
		expect(goalStatus(goal, f)?.lead).toBe("Behind.");
	});

	test("a new Goal's first share is on time before it has a pace", () => {
		const goal = vacation({
			record: { createdAt: "2026-11-01T05:00:00.000Z" },
			money: {
				progressMinor: 600000,
				addedThisMonthMinor: 600000,
				recentMonthsMinor: [0, 0, 0],
			},
		});
		expect(goalStatus(goal, f)?.lead).toBe("On time this month.");
	});

	test("a Goal made this month has no pace yet, with a date or without", () => {
		const record = { createdAt: "2026-11-01T05:00:00.000Z" };
		const money = { progressMinor: 0, recentMonthsMinor: [0, 0, 0] };
		for (const goal of [vacation({ record, money }), fund({ record, money })])
			expect(goalStatus(goal, f)).toEqual({
				lead: "",
				rest: "Your pace shows after a full month.",
				action: null,
			});
	});

	test("on pace says when it lands", () => {
		const goal = vacation({
			money: { recentMonthsMinor: [625000, 625000, 0] },
		});
		expect(read(goal)).toBe("On pace. At your pace, about Mar 2027.");
	});

	test("one paisa a month below the need is behind, 1 month late", () => {
		const goal = vacation({
			money: { recentMonthsMinor: [624999, 624999, 0] },
		});
		expect(read(goal)).toBe(
			"Behind. At your pace, about Apr 2027, 1 month late.",
		);
	});

	describe("a pace that leads past 50 years", () => {
		const money = { progressMinor: 0, recentMonthsMinor: [100, 100, 0] };

		test("without a date", () => {
			expect(read(fund({ money }))).toBe("At your pace, over 50 years.");
		});

		test("with a date it stays behind, and names no lateness", () => {
			expect(read(vacation({ money }))).toBe(
				"Behind. At your pace, over 50 years.",
			);
		});

		test("exactly 600 months still names its month", () => {
			const record = { targetMinor: 60000 };
			expect(read(fund({ record, money }))).toBe(
				"At your pace, about Nov 2076.",
			);
			expect(read(fund({ record: { targetMinor: 60001 }, money }))).toBe(
				"At your pace, over 50 years.",
			);
		});
	});

	describe("nothing added", () => {
		const created = (month: string) => ({
			createdAt: `${month}-01T06:00:00.000Z`,
		});
		const none = { progressMinor: 0, recentMonthsMinor: [0, 0, 0] };

		test.each([
			["2026-10", "Nothing added in the last full month."],
			["2026-09", "Nothing added in the last 2 full months."],
			["2026-08", "Nothing added in the last 3 full months."],
			["2024-01", "Nothing added in the last 3 full months."],
		])("a Goal from %s names the months its pace covers", (month, expected) => {
			const record = created(month);
			expect(read(fund({ record, money: none }))).toBe(expected);
			expect(read(vacation({ record, money: none }))).toBe(
				`Behind. ${expected}`,
			);
		});

		test("a negative pace says more was taken out", () => {
			const money = { recentMonthsMinor: [-300000, 100000, 0] };
			expect(read(fund({ money }))).toBe(
				"More taken out than added in the last 2 full months.",
			);
			expect(read(vacation({ money }))).toBe(
				"Behind. More taken out than added in the last 2 full months.",
			);
		});

		test("the first month is read in the profile's zone", () => {
			// 1 October in Kolkata, still 30 September in New York.
			const goal = fund({
				record: { createdAt: "2026-09-30T20:00:00.000Z" },
				money: none,
			});
			expect(nothingAddedText(goal, f)).toBe(
				"Nothing added in the last full month.",
			);
			expect(
				nothingAddedText(goal, { ...f, timezone: "America/New_York" }),
			).toBe("Nothing added in the last 2 full months.");
		});

		test("a page left open past the month's end never says 0 months", () => {
			const goal = fund({
				record: created("2026-11"),
				money: none,
				today: "2026-12-01",
			});
			expect(read(goal)).toBe("Nothing added in the last full month.");
		});
	});

	describe("a locked Goal", () => {
		test.each([
			["behind", vacation({ item: { locked: true } })],
			[
				"reached",
				vacation({
					money: { progressMinor: 3000000 },
					item: { locked: true },
				}),
			],
			[
				"passed",
				vacation({
					record: { targetDate: "2026-10-01" },
					item: { locked: true },
				}),
			],
		])("that is %s says only that, with nothing to press", (_what, goal) => {
			expect(goalStatus(goal, f)).toEqual({
				lead: "Locked.",
				rest: "Its Transactions can't change.",
				action: null,
			});
		});
	});

	test.each(["completed", "archived"] as const)("a %s Goal has none", (state) => {
		expect(goalStatus(vacation({ record: { state } }), f)).toBeNull();
	});

	test("dates and amounts follow the profile's formats", () => {
		const us = {
			...f,
			currency: "USD",
			numberLocale: "en-US",
			dateLocale: "en-US",
		} as const;
		expect(read(vacation(), us)).toBe(
			"Behind. At your pace, about Sep 2027, 6 months late.",
		);
		expect(
			read(
				vacation({
					record: { targetDate: "2026-11-30", targetMinor: 900000 },
				}),
				us,
			),
		).toBe("Due this month. $4,000.00 by Nov 30.");
	});
});

describe("overTargetText (BR-F06-18)", () => {
	test.each([
		[2999999, ""],
		[3000000, ""],
		[3000001, "Over target by ₹0.01."],
	])("%i of 3000000", (progressMinor, expected) => {
		expect(overTargetText({ progressMinor, targetMinor: 3000000 }, f)).toBe(
			expected,
		);
	});
});

// Each status is written from figures that can be null, so every mix the server can answer is
// tried: a sentence with a hole in it, or a "late" that is not, would show here.
test("no Goal the figures can produce reads broken", () => {
	const seen = new Set<PaceStatus>();
	const dates = [null, "2026-10-31", "2026-11-02", "2026-12-31", "2056-11-30"];
	const months = [
		[0, 0, 0],
		[1, 0, 0],
		[-1, 0, 0],
		[500000, -500000, 0],
		[200000, 300000, 100],
		[999999999999, 0, 0],
	];
	for (const targetDate of dates)
		for (const createdAt of ["2026-11-02", "2026-10-31", "2020-01-01"])
			for (const targetMinor of [1, 3000000, 999999999999])
				for (const progressMinor of [0, 500000, 3000000])
					for (const addedThisMonthMinor of [-100, 0, 500000])
						for (const recentMonthsMinor of months) {
							const goal = vacation({
								record: {
									targetDate,
									targetMinor,
									createdAt: `${createdAt}T06:00:00.000Z`,
								},
								money: {
									progressMinor,
									addedThisMonthMinor,
									recentMonthsMinor,
								},
							});
							seen.add(goal.paceStatus as PaceStatus);
							const text = read(goal) as string;
							const { paceStatus, projectedMonth } = goal;
							const late = / months? late\.$/.test(text);
							if (
								!/^[A-Z].*\.$/.test(text)
								|| /null|undefined|NaN|\.\.|\b0 (full )?months/.test(
									text,
								)
								|| late
									!== (paceStatus === "behind"
										&& projectedMonth !== null)
							)
								expect.fail(`${paceStatus}: ${text}`);
						}
	expect([...seen].sort()).toEqual(
		[
			"behind",
			"due",
			"early",
			"idle",
			"noDate",
			"onPace",
			"onTime",
			"passed",
			"reached",
		].sort(),
	);
});

describe("latenessText", () => {
	test.each([
		["2027-02", ""],
		["2027-03", ""],
		["2027-04", ", 1 month late"],
		["2028-03", ", 12 months late"],
		[null, ""],
	])("a March date and a projected month of %s: %j", (projectedMonth, text) => {
		expect(latenessText({ projectedMonth, targetDate: "2027-03-31" })).toBe(
			text,
		);
	});

	test("without a date nothing is late", () => {
		expect(latenessText({ projectedMonth: "2027-09", targetDate: null })).toBe(
			"",
		);
	});
});
