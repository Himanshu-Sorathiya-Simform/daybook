import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { transactionCreateSchema } from "@/lib/transactions/schemas";
import {
	addBody,
	addEffects,
	addLabel,
	addMessages,
	type AddValues,
	placeAdd,
	quickAmounts,
	startAdd,
} from "../add";
import { moved } from "./transactions";

const f = GOLDEN_FORMATS;
const NOW = new Date("2026-11-02T06:30:42.500Z");
const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const values = (over: Partial<AddValues> = {}): AddValues => ({
	amount: "5,000.00",
	date: null,
	note: "",
	...over,
});

describe("what it starts with (BR-F06-42)", () => {
	test.each([
		["golden Vacation, this month's share", VACATION, "5,000.00"],
		["golden Emergency fund, its usual month", FUND, "5,000.00"],
		[
			"its usual month less what this month has",
			goalItem("emergencyFund", { money: { addedThisMonthMinor: 200000 } }),
			"3,000.00",
		],
		[
			"all that remains, in the month it is due",
			goalItem("vacation", { record: { targetDate: "2026-11-30" } }),
			"25,000.00",
		],
		[
			"nothing without a pace",
			goalItem("emergencyFund", {
				money: { progressMinor: 0, recentMonthsMinor: [0, 0, 0] },
			}),
			"",
		],
		[
			"nothing once the target is reached",
			goalItem("vacation", { money: { progressMinor: 3000000 } }),
			"",
		],
		[
			"the last paisa",
			goalItem("vacation", { money: { progressMinor: 2999999 } }),
			"0.01",
		],
		[
			"the largest amount of one Transaction, when more is due",
			goalItem("vacation", {
				record: { targetDate: "2026-11-30", targetMinor: 999_999_999_999 },
			}),
			"99,99,99,999.99",
		],
	])("%s", (_name, goal, amount) => {
		expect(startAdd(goal, f)).toEqual({ amount, date: null, note: "" });
	});
});

describe("quick amounts (BR-F06-24)", () => {
	const labels = (goal: GoalItem, last?: number) =>
		quickAmounts(
			goal,
			last === undefined ? undefined : [moved(1, "2026-10-15", last)],
			f,
		).map((each) => each.label);

	test("golden Vacation has all its three, in order", () => {
		expect(quickAmounts(VACATION, [moved(1, "2026-10-15", 300000)], f)).toEqual([
			{ amountMinor: 500000, label: "₹5,000.00 keeps March on time" },
			{ amountMinor: 300000, label: "₹3,000.00 like last time" },
			{ amountMinor: 2500000, label: "₹25,000.00 finishes it" },
		]);
	});

	test("the last paisa finishes it", () => {
		expect(
			labels(goalItem("emergencyFund", { money: { progressMinor: 9999999 } })),
		).toEqual(["₹0.01, your usual month"]);
	});

	test("without a pace there is no usual month", () => {
		expect(
			labels(goalItem("emergencyFund", { item: { paceMinor: null } })),
		).toEqual(["₹90,000.00 finishes it"]);
	});

	// MON-5
	test.each([
		["the largest amount", 99_999_999_999, true],
		["one paisa more", 100_000_000_000, false],
	])("%s left: it finishes it: %s", (_name, left, shown) => {
		const goal = goalItem("emergencyFund", { item: { remainingMinor: left } });
		expect(labels(goal).some((each) => each.endsWith("finishes it"))).toBe(
			shown,
		);
	});

	test("a Goal without a date has its usual month in place of a share", () => {
		expect(labels(FUND, 300000)).toEqual([
			"₹5,000.00, your usual month",
			"₹3,000.00 like last time",
			"₹90,000.00 finishes it",
		]);
	});

	test("the usual month is at most what remains, and then said once", () => {
		const nearly = goalItem("emergencyFund", {
			money: { progressMinor: 9800000 },
		});
		expect(labels(nearly)).toEqual(["₹2,000.00, your usual month"]);
	});

	test("the last contribution is left out while it loads or after it failed", () => {
		expect(labels(VACATION)).toEqual([
			"₹5,000.00 keeps March on time",
			"₹25,000.00 finishes it",
		]);
	});

	test("the last contribution is the newest one, past any withdrawal", () => {
		const rows = [
			moved(4, "2026-10-20", -100000),
			moved(3, "2026-10-15", 200000),
			moved(2, "2026-10-01", 400000),
		];
		expect(quickAmounts(VACATION, rows, f)[1]?.label).toBe(
			"₹2,000.00 like last time",
		);
		expect(
			quickAmounts(VACATION, [moved(4, "2026-10-20", -100000)], f),
		).toHaveLength(2);
		expect(quickAmounts(VACATION, [], f)).toHaveLength(2);
	});

	test.each([
		["one paisa less than what remains", 2499999, true],
		["exactly what remains", 2500000, false],
		["more than what remains", 2500001, false],
	])("the last contribution, %s: shown %s", (_name, last, shown) => {
		expect(
			labels(VACATION, last).some((each) => each.endsWith("last time")),
		).toBe(shown);
	});

	test("an amount that is there already is not said twice", () => {
		expect(labels(VACATION, 500000)).toEqual([
			"₹5,000.00 keeps March on time",
			"₹25,000.00 finishes it",
		]);
	});

	test("on time this month: no share", () => {
		const onTime = goalItem("vacation", {
			money: { progressMinor: 1000000, addedThisMonthMinor: 500000 },
		});
		expect(onTime.startNowMinor).toBe(0);
		expect(labels(onTime)).toEqual(["₹20,000.00 finishes it"]);
	});

	test.each([
		["due this month", { targetDate: "2026-11-30" }],
		["past its date", { targetDate: "2026-10-10" }],
	])("%s: only what remains, and its pace is not offered", (_name, record) => {
		expect(labels(goalItem("vacation", { record }))).toEqual([
			"₹25,000.00 finishes it",
		]);
	});

	test("a pace of nothing, or below it, is not offered", () => {
		for (const recentMonthsMinor of [
			[0, 0, 0],
			[-500000, 0, 0],
		])
			expect(
				labels(goalItem("emergencyFund", { money: { recentMonthsMinor } })),
			).toEqual(["₹90,000.00 finishes it"]);
	});

	test("a Goal that has its target has none", () => {
		const reached = goalItem("vacation", { money: { progressMinor: 3000000 } });
		expect(labels(reached, 300000)).toEqual([]);
	});
});

describe("the message under each box", () => {
	test("an amount alone is enough", () => {
		expect(addMessages(values(), NOW, f)).toEqual({});
	});

	test("a box that is fine has no message at all, not an empty one", () => {
		expect(addMessages(values(), NOW, f)).toStrictEqual({});
	});

	test("the amount, in F03's words", () => {
		expect(addMessages(values({ amount: "" }), NOW, f)).toEqual({
			amount: "Enter an amount.",
		});
	});

	test.each([
		["2026-11-02", true],
		["2026-10-23", true],
		["2026-10-22", false],
		["2026-11-03", false],
	])("the date %s is fine: %s", (date, isFine) => {
		expect(addMessages(values({ date }), NOW, f).date).toBe(
			isFine ? undefined : "Choose today or one of the 10 days before.",
		);
	});

	test("the window is that of the day it is saved, in the profile's zone", () => {
		// Past midnight in India.
		const later = new Date("2026-11-02T18:31:00.000Z");
		expect(addMessages(values({ date: "2026-11-03" }), later, f)).toEqual({});
		expect(addMessages(values({ date: "2026-10-23" }), later, f)).toHaveProperty(
			"date",
		);
		expect(addMessages(values({ date: null }), later, f)).toEqual({});
	});

	test("a note of 500 characters is fine, and 501 is not", () => {
		expect(addMessages(values({ note: "a".repeat(500) }), NOW, f)).toEqual({});
		expect(addMessages(values({ note: "a".repeat(501) }), NOW, f)).toEqual({
			note: "Use 500 characters or fewer.",
		});
	});

	test("every box at once", () => {
		expect(
			Object.keys(
				addMessages(
					{ amount: "x", date: "2020-01-01", note: "a".repeat(501) },
					NOW,
					f,
				),
			),
		).toEqual(["amount", "date", "note"]);
	});
});

describe("what changes (F06 section 5)", () => {
	const effects = (goal: GoalItem, minor: number) =>
		addEffects(goal, minor, 8936300, f).map(({ label, before, after }) => [
			label,
			before,
			after,
		]);

	test("golden: 5,000.00 to Vacation", () => {
		expect(effects(VACATION, 500000)).toEqual([
			["Vacation", "₹5,000.00 · 16.7%", "₹10,000.00 · 33.3%"],
			["Needed to make March", "₹6,250.00 a month", "₹5,000.00 a month"],
			["Unallocated savings", "₹89,363.00", "₹84,363.00"],
		]);
	});

	test("the target reached, exactly and not a paisa before", () => {
		expect(effects(VACATION, 2500000)[1]?.[2]).toBe("Target reached");
		expect(effects(VACATION, 2499999)[1]?.[2]).toBe("₹0.01 a month");
	});

	test.each([
		["without a date", FUND],
		[
			"due this month",
			goalItem("vacation", { record: { targetDate: "2026-11-30" } }),
		],
		[
			"past its date",
			goalItem("vacation", { record: { targetDate: "2026-10-10" } }),
		],
		[
			"already there",
			goalItem("vacation", { money: { progressMinor: 3000000 } }),
		],
	])("a Goal %s needs nothing each month, so no line says so", (_name, goal) => {
		expect(effects(goal, 100).map(([label]) => label)).toEqual([
			goal.name,
			"Unallocated savings",
		]);
	});
});

describe("the button", () => {
	test("names the amount, or not without one", () => {
		expect(addLabel(500000, f)).toBe("Add ₹5,000.00");
		expect(addLabel(null, f)).toBe("Add money");
	});
});

describe("what it sends (F03 section 11)", () => {
	const ID = "0192f0c4-7a1e-7c3b-9d2a-000000000001";
	const at = { goalId: VACATION.id, id: ID, now: NOW };

	test("a contribution dated now, which the server's own check takes", () => {
		const body = addBody(values(), at, f);
		expect(body).toEqual({
			id: ID,
			type: "goal_contribution",
			amountMinor: 500000,
			currency: "INR",
			occurredAt: "2026-11-02T06:30:00.000Z",
			occurredOn: "2026-11-02",
			createdAt: "2026-11-02T06:30:42.500Z",
			goalId: VACATION.id,
			note: "",
		});
		expect(transactionCreateSchema.safeParse(body).success).toBe(true);
	});

	test("another day has the current time, on that day", () => {
		const body = addBody(values({ date: "2026-10-30", note: " Bonus " }), at, f);
		expect(body).toMatchObject({
			occurredAt: "2026-10-30T06:30:00Z",
			occurredOn: "2026-10-30",
			note: " Bonus ",
		});
		expect(transactionCreateSchema.parse(body)).toMatchObject({ note: "Bonus" });
	});

	test("nothing without an amount", () => {
		expect(addBody(values({ amount: "x" }), at, f)).toBeNull();
	});
});

test("the server's messages stand under their boxes", () => {
	expect(
		placeAdd({ amountMinor: "A", occurredOn: "D", note: "N", goalId: "G" }),
	).toEqual({ fields: { amount: "A", date: "D", note: "N" }, line: "G" });
	expect(placeAdd({ occurredAt: "D" }).fields).toEqual({ date: "D" });
});
