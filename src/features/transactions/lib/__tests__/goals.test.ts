import { describe, expect, test } from "vitest";

import {
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
	goalItem,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import {
	addedToGoals,
	entryOverSaving,
	goalChoice,
	offeredGoals,
	readOnlyReason,
} from "../goals";
import { goalRow, row } from "./fixtures";

/** The golden Goals with Vacation changed, and the limit of editable Goals. */
const listed = (item: Partial<GoalItem>, limit: number | null = 3): GoalList => ({
	...GOLDEN_GOAL_LIST,
	items: [goalItem("vacation", { item }), goalItem("emergencyFund")],
	summary: { ...GOLDEN_GOAL_LIST.summary, limit },
});

// AC-F03-81
describe("readOnlyReason (BR-F03-50, D-696)", () => {
	test("an active, unlocked Goal gives none", () => {
		expect(readOnlyReason(goalRow(), GOLDEN_GOAL_LIST)).toBeNull();
	});

	test.each([
		[
			{ state: "completed" },
			"Vacation is completed, so its Transactions can't be changed.",
		],
		[
			{ state: "archived" },
			"Vacation is archived, so its Transactions can't be changed.",
		],
		[
			{ locked: true },
			"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
		],
	] as const)("%o says why", (item, reason) => {
		expect(readOnlyReason(goalRow(), listed(item))).toBe(reason);
		expect(
			readOnlyReason(goalRow({ type: "goal_withdrawal" }), listed(item)),
		).toBe(reason);
	});

	test("names the limit it was locked by, and one Goal in the singular", () => {
		expect(readOnlyReason(goalRow(), listed({ locked: true }, 1))).toBe(
			"Vacation is locked. Upgrade, or choose it as your editable Goal.",
		);
	});

	test("Premium, with no limit, still keeps an ended Goal's rows", () => {
		expect(readOnlyReason(goalRow(), listed({}, null))).toBeNull();
		expect(readOnlyReason(goalRow(), listed({ state: "completed" }, null))).toBe(
			"Vacation is completed, so its Transactions can't be changed.",
		);
	});

	test("uses the Goal's name now, not the one the row was read with", () => {
		expect(
			readOnlyReason(goalRow(), listed({ name: "Goa", state: "archived" })),
		).toBe("Goa is archived, so its Transactions can't be changed.");
	});

	test("another Goal's state says nothing about this one", () => {
		const list = {
			...GOLDEN_GOAL_LIST,
			items: [
				goalItem("vacation"),
				goalItem("emergencyFund", { item: { state: "completed" } }),
			],
		};
		expect(readOnlyReason(goalRow(), list)).toBeNull();
	});

	test("none while the Goals are not known, or do not hold this one", () => {
		expect(readOnlyReason(goalRow(), undefined)).toBeNull();
		expect(
			readOnlyReason(goalRow(), { ...GOLDEN_GOAL_LIST, items: [] }),
		).toBeNull();
	});

	test("none for a row that has no Goal", () => {
		expect(readOnlyReason(row(), listed({ state: "archived" }))).toBeNull();
	});
});

const TO = "goal_contribution";
const FROM = "goal_withdrawal";

describe("offeredGoals (BR-F03-51, D-714)", () => {
	const g = (id: string, item: Partial<GoalItem> = {}) =>
		goalItem("vacation", {
			item: { id, name: id, progressMinor: 100, ...item },
		});
	const items = [
		g("full"),
		g("empty", { progressMinor: 0 }),
		g("demo", { demo: true }),
		g("locked", { locked: true }),
		g("done", { state: "completed" }),
		g("done-empty", { state: "completed", progressMinor: 0 }),
		g("old", { state: "archived" }),
		g("old-empty", { state: "archived", progressMinor: 0 }),
	];
	const ids = (
		type: Parameters<typeof offeredGoals>[0],
		editing: Parameters<typeof offeredGoals>[2] = null,
	) => offeredGoals(type, { items }, editing).map(({ id }) => id);

	test("To Goal offers the active, unlocked ones, empty or not, in the list's order", () => {
		expect(ids(TO)).toEqual(["full", "empty", "demo"]);
	});

	test("From Goal offers those with money in them, then completed and archived ones", () => {
		expect(ids(FROM)).toEqual(["full", "demo", "done", "old"]);
	});

	test("a Goal below zero has no money in it", () => {
		const below = [
			g("below", { progressMinor: -1 }),
			g("one", { progressMinor: 1 }),
		];
		expect(
			offeredGoals(FROM, { items: below }, null).map(({ id }) => id),
		).toEqual(["one"]);
	});

	test("an edit offers no ended Goal, since a Transaction can't move to one", () => {
		const own = { goalId: "full", demo: false };
		expect(ids(TO, own)).toEqual(["full", "empty", "demo"]);
		expect(ids(FROM, own)).toEqual(["full", "demo"]);
	});

	test.each(["empty", "locked", "done", "done-empty", "old-empty"])(
		"an edit always offers its own Goal, here %s, in its place",
		(goalId) => {
			for (const type of [TO, FROM] as const) {
				const offered = ids(type, { goalId, demo: false });
				expect(offered).toContain(goalId);
				const order = items.map(({ id }) => id);
				expect(offered).toEqual(order.filter((id) => offered.includes(id)));
			}
		},
	);

	test("demo data moves only between demo Goals", () => {
		expect(ids(TO, { goalId: "demo", demo: true })).toEqual(["demo"]);
		expect(ids(FROM, { goalId: "full", demo: true })).toEqual(["full", "demo"]);
	});

	test("no Goals offers none", () => {
		expect(offeredGoals(TO, { items: [] }, null)).toEqual([]);
	});
});

// AC-F03-79
describe("goalChoice (BR-F03-51)", () => {
	const said = (goal: GoalItem, type: typeof TO | typeof FROM = TO) => {
		const { title, detail } = goalChoice(goal, type, GOLDEN_FORMATS);
		return [title, detail];
	};

	test("golden, for To Goal and From Goal", () => {
		const [vacation, fund] = GOLDEN_GOAL_LIST.items as [GoalItem, GoalItem];
		expect(said(vacation)).toEqual([
			"Vacation · 16.7%",
			"₹6,250.00 a month to make March",
		]);
		expect(said(fund)).toEqual(["Emergency fund · 10.0%", "₹90,000.00 to go"]);
		expect(said(vacation, FROM)).toEqual([
			"Vacation · 16.7%",
			"₹5,000.00 in it",
		]);
		expect(said(fund, FROM)).toEqual([
			"Emergency fund · 10.0%",
			"₹10,000.00 in it",
		]);
	});

	test("carries the id, icon and color", () => {
		expect(goalChoice(goalItem("vacation"), TO, GOLDEN_FORMATS)).toMatchObject({
			id: goalItem("vacation").id,
			icon: "plane",
			color: "teal",
		});
	});

	test("due this month, or past its date, says what is left", () => {
		for (const targetDate of ["2026-11-30", "2026-10-31"])
			expect(said(goalItem("vacation", { record: { targetDate } }))[1]).toBe(
				"₹25,000.00 to go",
			);
	});

	test("the last 0.01 is still to go", () => {
		const almost = goalItem("emergencyFund", {
			money: { progressMinor: 9999999 },
		});
		expect(said(almost)[1]).toBe("₹0.01 to go");
	});

	test.each([
		[3000000, "Target reached"],
		[3360000, "Target reached"],
		[2999999, "₹0.01 a month to make March"],
	])("with %i in it says %s", (progressMinor, detail) => {
		expect(said(goalItem("vacation", { money: { progressMinor } }))[1]).toBe(
			detail,
		);
	});
});

// AC-F03-80
describe("addedToGoals (BR-F03-15, D-702)", () => {
	const of = (
		type: Parameters<typeof addedToGoals>[0]["type"],
		amountMinor: number,
	) => ({
		type,
		amountMinor,
	});

	test("a new contribution adds all of it, and nothing else adds any", () => {
		expect(addedToGoals(of(TO, 500), null)).toBe(500);
		for (const type of [FROM, "expense", "income", "refund"] as const)
			expect(addedToGoals(of(type, 500), null)).toBe(0);
	});

	test("an edited contribution adds the difference", () => {
		expect(addedToGoals(of(TO, 9500000), of(TO, 500000))).toBe(9000000);
		expect(addedToGoals(of(TO, 500000), of(TO, 500000))).toBe(0);
		expect(addedToGoals(of(TO, 400000), of(TO, 500000))).toBe(-100000);
	});

	test("a withdrawal turned into a contribution adds both amounts", () => {
		expect(addedToGoals(of(TO, 700), of(FROM, 300))).toBe(1000);
	});

	test("an edit that ends as a withdrawal adds none, even a smaller one", () => {
		expect(addedToGoals(of(FROM, 100), of(FROM, 300))).toBe(0);
		expect(addedToGoals(of(FROM, 100), of(TO, 300))).toBe(0);
	});
});

// AC-F03-80
describe("entryOverSaving (BR-F03-15)", () => {
	const WARNING =
		"This is more than your unallocated savings of ₹89,363.00. You can still save it.";
	const said = (
		amount: string,
		type: Parameters<typeof entryOverSaving>[0]["type"] = TO,
		editing: Parameters<typeof entryOverSaving>[1] = null,
	) =>
		entryOverSaving({ type, amount }, editing, GOLDEN_GOAL_LIST, GOLDEN_FORMATS);

	test("warns only above what is unallocated", () => {
		expect(said("89,363.00")).toBeNull();
		expect(said("89,363.01")).toBe(WARNING);
	});

	test("only a contribution is warned of", () => {
		for (const type of [FROM, "expense", "income", "refund"] as const)
			expect(said("90,000", type)).toBeNull();
	});

	test("an edit counts only what it adds to the saved row", () => {
		const saved = { type: TO, amountMinor: 500000 } as const;
		expect(said("94,363.00", TO, saved)).toBeNull();
		expect(said("94,363.01", TO, saved)).toBe(WARNING);
	});

	test.each(["", "abc"])("says nothing while the amount is %j", (amount) => {
		expect(said(amount)).toBeNull();
	});

	test("says nothing while the Goals are not known", () => {
		expect(
			entryOverSaving(
				{ type: TO, amount: "90,000" },
				null,
				undefined,
				GOLDEN_FORMATS,
			),
		).toBeNull();
	});
});
