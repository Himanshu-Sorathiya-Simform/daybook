import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalWritten } from "@/lib/goals/answers";
import { type GoalEditInput, goalUndoSchema } from "@/lib/goals/schemas";
import { confirmedNotice } from "../notices";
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
