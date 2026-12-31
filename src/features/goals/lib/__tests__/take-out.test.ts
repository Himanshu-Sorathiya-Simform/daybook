import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { goalTakeOutSchema } from "@/lib/goals/schemas";
import {
	canTakeAll,
	inItText,
	overText,
	placeTakeOut,
	takenMinor,
	takeOutBody,
	takeOutEffects,
	takeOutLabel,
	takeOutMessages,
	type TakeOutValues,
} from "../take-out";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const values = (over: Partial<TakeOutValues> = {}): TakeOutValues => ({
	amount: "2,000.00",
	to: "unallocated",
	payee: "",
	category: null,
	toGoalId: FUND.id,
	...over,
});
const MOST = "You can take out at most ₹5,000.00 from Vacation.";

describe("how much (BR-F06-25)", () => {
	test("what is in it", () => {
		expect(inItText(VACATION, f)).toBe("₹5,000.00 is in Vacation.");
	});

	test.each([
		["5,000.00", 500000, null],
		["5,000.01", null, MOST],
		["0.01", 1, null],
		["", null, null],
		["x", null, null],
	])("%j", (amount, taken, over) => {
		expect(takenMinor({ amount }, VACATION, f)).toBe(taken);
		expect(
			takeOutMessages(values({ amount }), VACATION, [], f).amount ?? null,
		).toBe(
			over
				?? (taken === null ?
					amount === "" ?
						"Enter an amount."
					:	"Enter a number, like 1,240.50."
				:	null),
		);
	});

	test("too much is said as it is typed, and nothing else is", () => {
		expect(overText(500001, VACATION, f)).toBe(MOST);
		expect(overText(500000, VACATION, f)).toBeNull();
		expect(overText(null, VACATION, f)).toBeNull();
	});

	test("Take all of it is there while one withdrawal can", () => {
		const can = (progressMinor: number) => canTakeAll({ progressMinor }, f);
		expect([can(0), can(1), can(99_999_999_999), can(100_000_000_000)]).toEqual([
			false,
			true,
			true,
			false,
		]);
	});

	test("boxes that are fine have no message at all, not an empty one", () => {
		expect(takeOutMessages(values(), VACATION, [FUND], f)).toStrictEqual({});
	});

	test("every box that is wrong says so at once", () => {
		expect(
			takeOutMessages(values({ amount: "", to: "expense" }), VACATION, [], f),
		).toEqual({
			amount: "Enter an amount.",
			payee: "Enter who you paid, or who paid you.",
			category: "Choose a category.",
		});
	});
});

describe("what changes (F06 section 5)", () => {
	const effects = (
		kind: Parameters<typeof takeOutEffects>[2],
		spending: Parameters<typeof takeOutEffects>[3]["spending"] = 1842000,
		goal = VACATION,
	) =>
		takeOutEffects(
			goal,
			200000,
			kind,
			{ unallocatedMinor: 8936300, spending },
			f,
		).map(({ label, before, after }) => [label, before, after]);
	const GOAL = ["Vacation", "₹5,000.00 · 16.7%", "₹3,000.00 · 10.0%"];

	test("back to unallocated", () => {
		expect(effects("unallocated")).toEqual([
			GOAL,
			["Unallocated savings", "₹89,363.00", "₹91,363.00"],
		]);
	});

	test("spent: the month's spending goes up and unallocated stays", () => {
		expect(effects("expense")).toEqual([
			GOAL,
			["Spending in November", "₹18,420.00", "₹20,420.00"],
			["Unallocated savings", "₹89,363.00", "₹89,363.00"],
		]);
	});

	test("a month with no spending yet, or more refunds than spending", () => {
		expect(effects("expense", 0)[1]).toEqual([
			"Spending in November",
			"₹0.00",
			"₹2,000.00",
		]);
		expect(effects("expense", -50000)[1]?.slice(1)).toEqual([
			"−₹500.00",
			"₹1,500.00",
		]);
	});

	test("its line waits while it loads, and is left out when it failed (BR-F06-49)", () => {
		const line = (spending: number | "loading" | null) =>
			takeOutEffects(
				VACATION,
				200000,
				"expense",
				{ unallocatedMinor: 0, spending },
				f,
			).map(({ label, isLoading }) => [label, isLoading ?? false]);
		expect(line("loading")[1]).toEqual(["Spending in November", true]);
		expect(line(0)[1]).toEqual(["Spending in November", false]);
		expect(line(null).map(([label]) => label)).toEqual([
			"Vacation",
			"Unallocated savings",
		]);
	});

	test("to another Goal: unallocated stays, and spending is not named", () => {
		expect(effects("goal")).toEqual([
			GOAL,
			["Unallocated savings", "₹89,363.00", "₹89,363.00"],
		]);
	});

	test("a completed Goal has no percent", () => {
		const completed = goalItem("vacation", { item: { state: "completed" } });
		expect(effects("unallocated", null, completed)[0]).toEqual([
			"Vacation",
			"₹5,000.00",
			"₹3,000.00",
		]);
	});
});

test.each([
	["unallocated", "Take out ₹2,000.00"],
	["expense", "Take out and add expense"],
	["goal", "Move ₹2,000.00"],
] as const)("the button, %s", (kind, label) => {
	expect(takeOutLabel(200000, kind, f)).toBe(label);
	expect(takeOutLabel(null, kind, f)).toBe("Take money out");
});

describe("what it sends (F06 section 11)", () => {
	const at = {
		withdrawalId: "0192f0c4-7a1e-7c3b-9d2a-000000000001",
		secondId: "0192f0c4-7a1e-7c3b-9d2a-000000000002",
		now: new Date("2026-11-02T06:30:42.500Z"),
	};

	test("one withdrawal dated now, which the server's own check takes", () => {
		const body = takeOutBody(values(), [FUND], at, f);
		expect(body).toEqual({
			withdrawalId: at.withdrawalId,
			amountMinor: 200000,
			currency: "INR",
			occurredAt: "2026-11-02T06:30:00.000Z",
			occurredOn: "2026-11-02",
			createdAt: "2026-11-02T06:30:42.500Z",
			to: { kind: "unallocated" },
		});
		expect(goalTakeOutSchema.safeParse(body).success).toBe(true);
	});

	test.each([
		[
			"expense",
			{ payee: "IndiGo", category: "travel" } as const,
			{
				kind: "expense",
				id: at.secondId,
				payee: "IndiGo",
				category: "travel",
			},
		],
		["goal", {}, { kind: "goal", id: at.secondId, goalId: FUND.id }],
	] as const)("with its %s", (to, over, sent) => {
		const body = takeOutBody(values({ to, ...over }), [FUND], at, f);
		expect(body?.to).toEqual(sent);
		expect(goalTakeOutSchema.safeParse(body).success).toBe(true);
	});

	test("nothing while a box is not filled in", () => {
		expect(takeOutBody(values({ amount: "" }), [FUND], at, f)).toBeNull();
		expect(takeOutBody(values({ to: "expense" }), [FUND], at, f)).toBeNull();
	});
});

test("the server's messages stand under their boxes", () => {
	expect(
		placeTakeOut({
			amountMinor: "A",
			"to.payee": "P",
			"to.category": "C",
			"to.goalId": "G",
			withdrawalId: "W",
		}),
	).toEqual({
		fields: { amount: "A", payee: "P", category: "C", toGoalId: "G" },
		line: "W",
	});
});
