import { describe, expect, test } from "vitest";

import { GOLDEN_GOAL_LIST, goalItem } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { readOnlyReason } from "../goals";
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
