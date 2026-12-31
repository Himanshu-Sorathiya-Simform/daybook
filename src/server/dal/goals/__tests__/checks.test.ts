// @vitest-environment node
import { describe, expect, test } from "vitest";

import type { ApiError } from "../../../api/errors";
import { goldenContext } from "../../transactions/__tests__/helpers";
import { judgeNewRow } from "../checks";
import type { LockedGoal } from "../lock";

/** `judgeNewRow`, a new Goal Transaction against its locked Goal (BR-F03-13, BR-F03-14,
 * BR-F06-11). The checks that take the locks themselves run in checks.integration.test.ts. */

const VACATION: LockedGoal = {
	id: "vacation",
	name: "Vacation",
	state: "active",
	demo: false,
	locked: false,
	progressMinor: 500000,
};

type Row = Parameters<typeof judgeNewRow>[2];
const put = (amountMinor: number): Row => ({
	type: "goal_contribution",
	amountMinor,
	goalId: "vacation",
});
const take = (amountMinor: number): Row => ({
	...put(amountMinor),
	type: "goal_withdrawal",
});

/** What the row is refused with, or `null` when the Goal takes it. */
function refused(
	row: Row,
	goal: Partial<LockedGoal> | null = {},
	at?: Parameters<typeof judgeNewRow>[3],
) {
	const goals = new Map(goal ? [["vacation", { ...VACATION, ...goal }]] : []);
	try {
		judgeNewRow(goldenContext("u"), goals, row, at);
	} catch (error) {
		const { code, message, fields, details } = error as ApiError;
		return { code, message, fields, details };
	}
	return null;
}

const DEEP = { goalId: "money.to.goalId", amountMinor: "money.amountMinor" };

describe("the Goal", () => {
	test("one the user does not have is parent_missing, at the path the request has it", () => {
		expect(refused(put(100), null)).toMatchObject({
			code: "parent_missing",
			fields: { goalId: "Choose a Goal." },
		});
		expect(refused(put(100), null, DEEP)?.fields).toEqual({
			"money.to.goalId": "Choose a Goal.",
		});
	});

	test("an active one takes money in and out", () => {
		expect(refused(put(100))).toBeNull();
		expect(refused(take(100))).toBeNull();
	});

	test.each(["completed", "archived"] as const)(
		"one that is %s takes money out, never in",
		(state) => {
			expect(refused(take(100), { state })).toBeNull();
			expect(refused(put(100), { state })).toMatchObject({
				code: "goal_read_only",
				message: `Vacation is ${state}. Reopen it to add money.`,
				details: { goalId: "vacation", state, locked: false },
			});
		},
	);

	test("a locked one takes neither", () => {
		for (const row of [put(100), take(100)]) {
			expect(refused(row, { locked: true })).toMatchObject({
				code: "goal_read_only",
				message:
					"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
				details: { goalId: "vacation", state: "active", locked: true },
			});
		}
	});
});

describe("the floor", () => {
	const below = {
		code: "validation_failed",
		fields: {
			amountMinor:
				"This would take Vacation below zero. Change or remove a withdrawal first.",
		},
	};

	test("a withdrawal may take all there is, and not a paisa more", () => {
		expect(refused(take(500000))).toBeNull();
		expect(refused(take(500001))).toMatchObject({
			code: "validation_failed",
			fields: {
				amountMinor: "You can take out at most ₹5,000.00 from Vacation.",
			},
		});
	});

	test("an empty Goal names zero as the most", () => {
		expect(refused(take(1), { progressMinor: 0 })?.fields).toEqual({
			amountMinor: "You can take out at most ₹0.00 from Vacation.",
		});
	});

	test("a Goal already below zero names no amount, whichever way the money goes", () => {
		expect(refused(take(1), { progressMinor: -100 })).toMatchObject(below);
		expect(refused(put(99), { progressMinor: -100 })).toMatchObject(below);
	});

	test("a contribution that brings it back to zero is taken", () => {
		expect(refused(put(100), { progressMinor: -100 })).toBeNull();
	});

	test("the refusal is at the path the request has the amount", () => {
		expect(Object.keys(refused(take(500001), {}, DEEP)?.fields ?? {})).toEqual([
			"money.amountMinor",
		]);
	});
});
