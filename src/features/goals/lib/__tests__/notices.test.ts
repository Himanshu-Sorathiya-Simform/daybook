import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalWritten } from "@/lib/goals/answers";
import type { Transaction } from "@/lib/transactions/model";
import { type GoalEditInput, goalUndoSchema } from "@/lib/goals/schemas";
import { confirmedNotice, writtenGoal } from "../notices";
import { moved } from "./transactions";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");
const answer = (
	over: Parameters<typeof goalItem>[1] = {},
	transactions: GoalWritten["transactions"] = [],
): GoalWritten => ({
	goal: goalItem("vacation", over),
	transactions,
	currency: "INR",
});
const OPENING = moved(1, "2026-11-02", 500000);

const edited = (sent: GoalEditInput, before = VACATION) =>
	confirmedNotice(
		{
			kind: "edit",
			before,
			sent,
			saved: answer({ record: { name: sent.name ?? "Vacation", version: 8 } }),
		},
		f,
	);

describe("a new Goal (BR-F06-31)", () => {
	test("alone", () => {
		const notice = confirmedNotice(
			{
				kind: "create",
				saved: answer({ record: { name: "New laptop", version: 1 } }),
			},
			f,
		);
		expect(notice).toEqual({
			goalId: VACATION.id,
			text: "New laptop created.",
			undo: {
				body: {
					transactions: [],
					goal: { id: VACATION.id, version: 1, previous: null },
				},
				changes: { goals: "count", rows: "none" },
			},
		});
		expect(goalUndoSchema.safeParse(notice.undo?.body).success).toBe(true);
	});

	test("with an opening amount: it is named, and Undo takes both back", () => {
		const notice = confirmedNotice(
			{
				kind: "create",
				saved: answer({ record: { name: "New laptop", version: 1 } }, [
					OPENING,
				]),
			},
			f,
		);
		expect(notice.text).toBe(
			"New laptop created. ₹5,000.00 added from your unallocated savings.",
		);
		expect(notice.undo).toEqual({
			body: {
				transactions: [{ id: OPENING.id, version: OPENING.version }],
				goal: { id: VACATION.id, version: 1, previous: null },
			},
			changes: { goals: "count", rows: "goal" },
		});
		expect(goalUndoSchema.safeParse(notice.undo?.body).success).toBe(true);
	});
});

describe("an edit (BR-F06-31, BR-F06-32)", () => {
	test.each<[GoalEditInput, object]>([
		[{ name: "Japan" }, { name: "Vacation" }],
		[
			{ targetMinor: 4000000, currency: "INR" },
			{ targetMinor: 3000000, currency: "INR" },
		],
		[{ targetDate: "2027-06-30" }, { targetDate: "2027-03-31" }],
		[{ targetDate: null }, { targetDate: "2027-03-31" }],
		[{ icon: "car" }, { icon: "plane" }],
		[{ color: "pink" }, { color: "teal" }],
		[
			{ name: "Japan", icon: "car", color: "pink" },
			{ name: "Vacation", icon: "plane", color: "teal" },
		],
	])("%j: Undo puts back that alone", (sent, previous) => {
		const notice = edited(sent);
		expect(notice.undo).toEqual({
			body: {
				transactions: [],
				goal: { id: VACATION.id, version: 8, previous },
			},
			changes: { goals: "same", rows: "none" },
		});
		expect(goalUndoSchema.safeParse(notice.undo?.body).success).toBe(true);
	});

	test("it is named as it is now", () => {
		expect(edited({ name: "Japan" }).text).toBe("Japan saved.");
		expect(edited({ color: "pink" }).text).toBe("Vacation saved.");
	});

	test("a first date is put back to none, which is not a delete", () => {
		const before = goalItem("emergencyFund");
		expect(
			edited({ targetDate: "2027-05-31" }, before).undo?.body.goal?.previous,
		).toEqual({ targetDate: null });
	});

	test("a field sent as it already was has nothing to put back", () => {
		expect(
			edited({ name: "Japan", color: "teal" }).undo?.body.goal?.previous,
		).toEqual({ name: "Vacation" });
	});

	// Keep mine after another device made the same change. `previous: null` would delete the Goal.
	test("an edit that changed nothing has no Undo", () => {
		const notice = edited({ color: "teal", targetDate: "2027-03-31" });
		expect(notice.text).toBe("Vacation saved.");
		expect(notice.undo).toBeNull();
	});
});

describe("money (BR-F06-31, BR-F06-32)", () => {
	const wrote = (transactions: Transaction[]) => ({
		goals: [],
		transactions,
		currency: "INR" as const,
	});
	const added = (minor: number, before = VACATION) =>
		confirmedNotice(
			{ kind: "add", before, saved: moved(1, "2026-11-02", minor) },
			f,
		);
	const tookOut = (...second: Transaction[]) =>
		confirmedNotice(
			{
				kind: "take-out",
				before: VACATION,
				saved: wrote([moved(1, "2026-11-02", -200000), ...second]),
			},
			f,
		);
	const expense: Transaction = {
		...moved(2, "2026-11-02", 200000),
		type: "expense",
		payee: "IndiGo",
		category: "travel",
		goalId: null,
		goal: null,
		version: 4,
	};
	const contribution: Transaction = {
		...moved(2, "2026-11-02", 200000),
		goal: { id: "e", name: "Emergency fund", icon: "shield", color: "blue" },
	};

	test("added", () => {
		const notice = added(500000);
		expect(notice).toEqual({
			goalId: VACATION.id,
			text: "Added ₹5,000.00 to Vacation.",
			undo: {
				body: {
					transactions: [{ id: moved(1, "2026-11-02", 1).id, version: 1 }],
					goal: null,
				},
				changes: { goals: "same", rows: "goal" },
			},
		});
		expect(goalUndoSchema.safeParse(notice.undo?.body).success).toBe(true);
	});

	test.each([
		["a paisa short", 2499999, false],
		["exactly", 2500000, true],
		["past it", 2600000, true],
	])("the target, %s", (_name, minor, isReached) => {
		expect(added(minor).text.endsWith(" It has reached its target.")).toBe(
			isReached,
		);
	});

	test("a Goal that had its target has not just reached it", () => {
		const full = goalItem("vacation", { money: { progressMinor: 3000000 } });
		expect(added(100, full).text).toBe("Added ₹1.00 to Vacation.");
	});

	test("taken out, and where it went", () => {
		expect(tookOut().text).toBe(
			"Took ₹2,000.00 out of Vacation. ₹2,000.00 is back in your unallocated savings.",
		);
		expect(tookOut(expense).text).toBe(
			"Took ₹2,000.00 out of Vacation. ₹2,000.00 recorded as spent at IndiGo.",
		);
		expect(tookOut(contribution).text).toBe(
			"Took ₹2,000.00 out of Vacation. ₹2,000.00 moved to Emergency fund.",
		);
	});

	test("Undo takes back both rows at their versions, and an expense reaches further", () => {
		const { undo } = tookOut(expense);
		expect(undo?.body.transactions).toEqual([
			{ id: moved(1, "2026-11-02", 1).id, version: 1 },
			{ id: expense.id, version: 4 },
		]);
		expect(undo?.changes).toEqual({ goals: "same", rows: "expense" });
		expect(tookOut(contribution).undo?.changes.rows).toBe("goal");
		expect(tookOut().undo?.body.transactions).toHaveLength(1);
	});

	test("shared out: the total the server wrote, about no one Goal", () => {
		const share = (...rows: Transaction[]) =>
			confirmedNotice({ kind: "share", saved: wrote(rows) }, f);
		const two = share(
			moved(1, "2026-11-02", 500000),
			moved(2, "2026-11-02", 500000),
		);
		expect(two).toMatchObject({
			goalId: null,
			text: "Added ₹10,000.00 to 2 Goals.",
			undo: { changes: { goals: "same", rows: "goal" } },
		});
		expect(two.undo?.body.transactions).toHaveLength(2);
		expect(share(moved(1, "2026-11-02", 100)).text).toBe(
			"Added ₹1.00 to 1 Goal.",
		);
	});

	test("the Goal a write is about", () => {
		const saved = wrote([]);
		expect(writtenGoal({ kind: "share", saved })).toBeNull();
		expect(writtenGoal({ kind: "take-out", before: VACATION, saved })).toBe(
			VACATION.id,
		);
		expect(
			writtenGoal({
				kind: "create",
				saved: answer({ record: { id: "new" } }),
			}),
		).toBe("new");
	});
});
