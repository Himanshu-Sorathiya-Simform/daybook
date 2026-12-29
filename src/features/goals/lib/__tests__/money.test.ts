import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import {
	amountIssue,
	amountOf,
	canAddMoney,
	canTakeOut,
	datedNow,
	goalEffect,
	savedGoal,
	unallocatedEffect,
	valuesOf,
} from "../money";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");

describe("which buttons a Goal has (BR-F06-23, step 5)", () => {
	test.each([
		["active", {}, true, true],
		["active and empty", { progressMinor: 0 }, true, false],
		["active with one paisa", { progressMinor: 1 }, true, true],
		["locked", { locked: true }, false, false],
		["completed", { state: "completed" }, false, true],
		[
			"completed and empty",
			{ state: "completed", progressMinor: 0 },
			false,
			false,
		],
		["archived", { state: "archived" }, false, true],
		[
			"archived and empty",
			{ state: "archived", progressMinor: 0 },
			false,
			false,
		],
	] as const)("%s: add %s", (_name, item, add, take) => {
		const goal = goalItem("vacation", { item });
		expect([canAddMoney(goal), canTakeOut(goal)]).toEqual([add, take]);
	});
});

describe("the Goal the dialog shows", () => {
	test("as last read, not as it was when the dialog opened", () => {
		const now = goalItem("vacation", { money: { progressMinor: 1 } });
		expect(
			savedGoal({ items: [goalItem("emergencyFund"), now] }, VACATION),
		).toBe(now);
	});

	test("as it was, once it is gone", () => {
		expect(savedGoal({ items: [] }, VACATION)).toBe(VACATION);
	});
});

describe("the amount (F03 section 8)", () => {
	test.each([
		["5,000", 500000, null],
		["0.01", 1, null],
		["", null, "Enter an amount."],
		["0", null, "Enter an amount above zero."],
		["abc", null, "Enter a number, like 1,240.50."],
		["1.234", null, "Use at most 2 decimal places."],
	])("%j", (text, minor, issue) => {
		expect(amountOf(text, f)).toBe(minor);
		expect(amountIssue(text, f)).toBe(issue);
	});
});

describe("when it is dated", () => {
	test("now, in whole minutes, on the day of the profile's zone", () => {
		// 00:10 on 3 November in India, still the 2nd in London.
		const now = new Date("2026-11-02T18:40:59.999Z");
		expect(datedNow(now, f)).toEqual({
			occurredAt: "2026-11-02T18:40:00.000Z",
			occurredOn: "2026-11-03",
		});
		expect(datedNow(now, { timezone: "Europe/London" }).occurredOn).toBe(
			"2026-11-02",
		);
	});
});

describe("what changes (BR-F06-29)", () => {
	test("an active Goal has its percent, going in and coming out", () => {
		expect(goalEffect(VACATION, 500000, f)).toEqual({
			label: "Vacation",
			before: "₹5,000.00 · 16.7%",
			after: "₹10,000.00 · 33.3%",
		});
		expect(goalEffect(VACATION, -200000, f).after).toBe("₹3,000.00 · 10.0%");
		expect(goalEffect(VACATION, -500000, f).after).toBe("₹0.00 · 0.0%");
	});

	test("one paisa short of the target is 99.9%, and past it the real percent", () => {
		expect(goalEffect(VACATION, 2499999, f).after).toBe("₹29,999.99 · 99.9%");
		expect(goalEffect(VACATION, 2500000, f).after).toBe("₹30,000.00 · 100.0%");
		expect(goalEffect(VACATION, 2860000, f).after).toBe("₹33,600.00 · 112.0%");
	});

	test.each(["completed", "archived"] as const)(
		"a %s Goal has no percent, as in its panel",
		(state) => {
			const goal = goalItem("vacation", { item: { state } });
			expect(goalEffect(goal, -200000, f)).toEqual({
				label: "Vacation",
				before: "₹5,000.00",
				after: "₹3,000.00",
			});
		},
	);

	test("unallocated savings go down, up, below zero or nowhere", () => {
		const after = (change: number) =>
			unallocatedEffect(8936300, change, f).after;
		expect(unallocatedEffect(8936300, -500000, f)).toEqual({
			label: "Unallocated savings",
			before: "₹89,363.00",
			after: "₹84,363.00",
		});
		expect(after(200000)).toBe("₹91,363.00");
		expect(after(0)).toBe("₹89,363.00");
		expect(after(-8936301)).toBe("−₹0.01");
	});
});

describe("telling two presses apart (D-708)", () => {
	const body = {
		amountMinor: 500000,
		occurredOn: "2026-11-02",
		occurredAt: "2026-11-02T06:30:00.000Z",
		createdAt: "2026-11-02T06:30:12.000Z",
	};

	test("a later press with the same values is the same request", () => {
		expect(
			valuesOf({
				...body,
				occurredAt: "2026-11-02T06:31:00.000Z",
				createdAt: "2026-11-02T06:31:05.000Z",
			}),
		).toBe(valuesOf(body));
	});

	test.each([
		["amount", { amountMinor: 300000 }],
		["day", { occurredOn: "2026-11-01" }],
	])("another %s is another request", (_name, change) => {
		expect(valuesOf({ ...body, ...change })).not.toBe(valuesOf(body));
	});
});
