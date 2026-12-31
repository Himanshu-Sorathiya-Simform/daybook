import { describe, expect, test } from "vitest";

import { maxMinor } from "@/lib/currency";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import { goalStateSchema } from "@/lib/goals/schemas";
import type { DestinationValues } from "../destination";
import {
	archiveEffects,
	archiveNote,
	endingBody,
	endingChoice,
	endingLabel,
	endingOptions,
	endingQuestion,
	endingValues,
	placeEnding,
	startEnding,
} from "../ending";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const CAR = goalItem("vacation", { item: { id: "car", name: "Car" } });
const MOST = maxMinor("INR");
const holding = (progressMinor: number) => ({ ...VACATION, progressMinor });
const values = (over: Partial<DestinationValues> = {}): DestinationValues => ({
	to: "keep",
	payee: "",
	category: null,
	toGoalId: null,
	...over,
});

test("Complete starts on keeping the money, Archive on returning it (BR-F06-43)", () => {
	expect(startEnding("completed", [FUND, CAR])).toEqual({
		to: "keep",
		payee: "",
		category: null,
		toGoalId: FUND.id,
	});
	expect(startEnding("archived", [])).toMatchObject({
		to: "unallocated",
		toGoalId: null,
	});
});

describe("the choice that holds", () => {
	test("any, while it can be made", () => {
		for (const to of ["keep", "unallocated", "expense", "goal"] as const)
			expect(
				endingValues(values({ to }), "archived", VACATION, [FUND], f).to,
			).toBe(to);
	});

	test.each([0, MOST + 1])("%i in it can only be kept", (minor) => {
		for (const to of ["unallocated", "expense", "goal"] as const)
			expect(
				endingValues(values({ to }), "archived", holding(minor), [FUND], f),
			).toEqual(values());
	});

	test("the largest amount of one withdrawal can still go", () => {
		const chosen = values({ to: "unallocated" });
		expect(endingValues(chosen, "archived", holding(MOST), [], f)).toBe(chosen);
	});

	test("a move with no other Goal left goes back to where each starts", () => {
		const move = values({ to: "goal", payee: "IndiGo" });
		expect(endingValues(move, "completed", VACATION, [], f)).toEqual({
			...move,
			to: "keep",
		});
		expect(endingValues(move, "archived", VACATION, [], f).to).toBe(
			"unallocated",
		);
	});
});

describe("the choices (BR-F06-28)", () => {
	const read = (...given: Parameters<typeof endingOptions>) =>
		endingOptions(...given).map(({ value, label, description }) => [
			value,
			label,
			description,
		]);

	test("Complete", () => {
		expect(read("completed", VACATION, [FUND, CAR], f)).toEqual([
			[
				"keep",
				"Keep it here until I spend it",
				"Vacation moves to Completed. You can still take the money out from there.",
			],
			["expense", "I've spent it", "Adds the expense and empties the Goal."],
			[
				"unallocated",
				"Return it to my unallocated savings",
				"It stays yours to spend or save.",
			],
			["goal", "Move it to another Goal", undefined],
		]);
	});

	test("Archive, with one other Goal named", () => {
		expect(read("archived", VACATION, [FUND], f)).toEqual([
			["unallocated", "Return it to my unallocated savings", undefined],
			[
				"keep",
				"Leave it in Vacation",
				"It stays set aside, and doesn't show as money you can use.",
			],
			["expense", "I spent it", "Also adds the expense."],
			["goal", "Move it to Emergency fund", undefined],
		]);
	});

	test.each(["completed", "archived"] as const)(
		"%s: no other Goal, no move; too much for one withdrawal, only keeping",
		(to) => {
			expect(read(to, VACATION, [], f).map(([value]) => value)).not.toContain(
				"goal",
			);
			expect(
				read(to, holding(MOST + 1), [FUND], f).map(([value]) => value),
			).toEqual(["keep"]);
		},
	);
});

test("the question names the amount", () => {
	expect(endingQuestion("completed", holding(3000000), f)).toBe(
		"What happens to the ₹30,000.00?",
	);
	expect(endingQuestion("archived", VACATION, f)).toBe("₹5,000.00 is still in it");
});

test("Archive's note names the place only when one becomes free", () => {
	expect(archiveNote("Vacation", true)).toBe(
		"Vacation moves to Archived and frees a place for another Goal. You can reopen it later.",
	);
	expect(archiveNote("Vacation", false)).toBe(
		"Vacation moves to Archived. You can reopen it later.",
	);
});

test.each([
	["completed", "keep", "Mark as completed"],
	["completed", "unallocated", "Mark as completed"],
	["completed", "goal", "Mark as completed"],
	["archived", "unallocated", "Archive and return ₹5,000.00"],
	["archived", "goal", "Archive and move ₹5,000.00"],
	["archived", "keep", "Archive Vacation"],
	["archived", "expense", "Archive Vacation"],
] as const)("%s with %s: the button says %s", (to, kind, text) => {
	expect(endingLabel(to, VACATION, kind, f)).toBe(text);
});

describe("what Archive changes (BR-F06-28)", () => {
	const { summary } = GOLDEN_GOAL_LIST;
	const read = (kind: Parameters<typeof archiveEffects>[1], thisMonthMinor = 0) =>
		archiveEffects(
			VACATION,
			kind,
			{ ...summary, toGoals: { thisMonthMinor, lastMonthMinor: 0 } },
			f,
		)?.map(({ label, before, after }) => `${label}: ${before} > ${after}`);

	test("returned: unallocated grows, and To Goals can go below zero", () => {
		expect(read("unallocated")).toEqual([
			"Unallocated savings: ₹89,363.00 > ₹94,363.00",
			"To Goals in November: ₹0.00 > −₹5,000.00",
		]);
		expect(read("unallocated", 700000)?.[1]).toBe(
			"To Goals in November: ₹7,000.00 > ₹2,000.00",
		);
	});

	test("spent: only To Goals moves", () => {
		expect(read("expense")).toEqual([
			"Unallocated savings: ₹89,363.00 > ₹89,363.00",
			"To Goals in November: ₹0.00 > −₹5,000.00",
		]);
	});

	test("moved to another Goal: neither does", () => {
		expect(read("goal", 100000)).toEqual([
			"Unallocated savings: ₹89,363.00 > ₹89,363.00",
			"To Goals in November: ₹1,000.00 > ₹1,000.00",
		]);
	});

	test("kept: nothing to show", () => {
		expect(read("keep")).toBeUndefined();
		expect(archiveEffects(VACATION, "keep", summary, f)).toBeNull();
	});
});

describe("one choice told from another", () => {
	const of = (over: Partial<DestinationValues>, minor = 500000) =>
		endingChoice(values(over), holding(minor), [FUND, CAR]);

	test("the same twice is the same", () => {
		expect(of({ to: "expense", payee: "IndiGo", category: "travel" })).toBe(
			of({ to: "expense", payee: "IndiGo", category: "travel" }),
		);
	});

	test("boxes that do not count make no difference", () => {
		expect(of({ to: "unallocated", payee: "IndiGo" })).toBe(
			of({ to: "unallocated", toGoalId: CAR.id }),
		);
		expect(of({ payee: "IndiGo" })).toBe(of({ category: "travel" }));
	});

	test("another place, payee, category, Goal or amount is another", () => {
		const all = [
			of({ to: "keep" }),
			of({ to: "unallocated" }),
			of({ to: "unallocated" }, 600000),
			of({ to: "expense", payee: "IndiGo", category: "travel" }),
			of({ to: "expense", payee: "IndiGo", category: "food" }),
			of({ to: "expense", payee: "Air India", category: "travel" }),
			of({ to: "goal", toGoalId: FUND.id }),
			of({ to: "goal", toGoalId: CAR.id }),
		];
		expect(new Set(all).size).toBe(all.length);
	});
});

describe("the request (BR-F06-43)", () => {
	const STAMP = {
		withdrawalId: "01930000-0000-7000-8000-000000000001",
		secondId: "01930000-0000-7000-8000-000000000002",
		now: new Date("2026-11-02T06:30:42.500Z"),
	};
	const AT = "2026-11-02T06:30:42.500Z";
	const body = (over: Partial<DestinationValues>, to = "archived" as const) =>
		endingBody(to, values(over), VACATION, [FUND, CAR], STAMP, f);
	const money = {
		kind: "take-out",
		withdrawalId: STAMP.withdrawalId,
		amountMinor: 500000,
		currency: "INR",
		// In whole minutes, on the profile zone's day.
		occurredAt: "2026-11-02T06:30:00.000Z",
		occurredOn: "2026-11-02",
		createdAt: AT,
	};

	test("kept: the state and its time alone", () => {
		expect(body({})).toEqual({ state: "archived", changedAt: AT });
		expect(endingBody("completed", values(), VACATION, [], STAMP, f)).toEqual({
			state: "completed",
			changedAt: AT,
		});
	});

	test.each([
		[{ to: "unallocated" as const }, { kind: "unallocated" }],
		[
			{ to: "expense" as const, payee: "IndiGo", category: "travel" as const },
			{
				kind: "expense",
				id: STAMP.secondId,
				payee: "IndiGo",
				category: "travel",
			},
		],
		[
			{ to: "goal" as const, toGoalId: CAR.id },
			{ kind: "goal", id: STAMP.secondId, goalId: CAR.id },
		],
	])("all of it goes: %o", (over, to) => {
		expect(body(over)).toEqual({
			state: "archived",
			changedAt: AT,
			money: { ...money, to },
		});
	});

	test("the server takes each of them", () => {
		for (const over of [
			{},
			{ to: "unallocated" as const },
			{ to: "goal" as const, toGoalId: FUND.id },
		])
			expect(goalStateSchema.safeParse(body(over)).success).toBe(true);
	});

	test("nothing is sent while a box is not filled in", () => {
		expect(body({ to: "expense", payee: "IndiGo" })).toBeNull();
		expect(body({ to: "goal", toGoalId: "gone" })).toBeNull();
	});
});

test("the server's messages: under their boxes, the amount's as the line", () => {
	expect(
		placeEnding({
			"money.to.payee": "p",
			"money.to.category": "c",
			"money.to.goalId": "g",
			"money.amountMinor": "a",
		}),
	).toEqual({ fields: { payee: "p", category: "c", toGoalId: "g" }, line: "a" });
	expect(placeEnding({ state: "s" })).toEqual({ fields: {}, line: "s" });
});
