// @vitest-environment node
import { describe, expect, test } from "vitest";

import { choiceIssue, lockedGoalIds, needsChoice } from "../locks";
import type { GoalState } from "../model";

const goal = (
	id: string,
	month: number,
	changes: { state?: GoalState; keepEditable?: boolean } = {},
) => ({
	id,
	state: "active" as GoalState,
	keepEditable: false,
	createdAt: new Date(Date.UTC(2025, month - 1, 1)).toISOString(),
	...changes,
});

/** The `lapsed` account (F06 section 5): Goals created in months 1, 2, 3, 10 and 14. */
const MONTHS = [1, 2, 3, 10, 14];
const lapsed = (picked: number[] = [], archived: number[] = []) =>
	MONTHS.map((month) =>
		goal(`m${month}`, month, {
			keepEditable: picked.includes(month),
			state: archived.includes(month) ? "archived" : "active",
		}),
	);
const locked = (goals: Parameters<typeof lockedGoalIds>[0], limit: number | null) =>
	[...lockedGoalIds(goals, limit)].sort();

describe("section 5's walkthrough (AC-F06-06)", () => {
	test("no choice: the three oldest stay editable", () => {
		expect(locked(lapsed(), 3)).toEqual(["m10", "m14"]);
	});

	test("months 1, 10 and 14 picked: 2 and 3 lock instead", () => {
		expect(locked(lapsed([1, 10, 14]), 3)).toEqual(["m2", "m3"]);
	});

	test("then month 1 archived: the oldest unpicked tops up, so only 3 is locked", () => {
		expect(locked(lapsed([1, 10, 14], [1]), 3)).toEqual(["m3"]);
	});

	test("Premium again: nothing is locked, picked or not", () => {
		expect(locked(lapsed([1, 10, 14]), null)).toEqual([]);
	});
});

describe("the locks (BR-F06-12)", () => {
	test("no Goals, and exactly as many as the limit, lock nothing", () => {
		expect(locked([], 3)).toEqual([]);
		expect(locked(lapsed([], [10, 14]), 3)).toEqual([]);
		expect(locked(lapsed([], [14]), 3)).toEqual(["m10"]);
	});

	test("more picked than the limit: the oldest picked stay", () => {
		expect(locked(lapsed([2, 3, 10, 14]), 3)).toEqual(["m1", "m14"]);
	});

	test("completed and archived Goals neither count nor lock, though picked", () => {
		const ended = [
			goal("done", 1, { state: "completed", keepEditable: true }),
			goal("gone", 1, { state: "archived", keepEditable: true }),
		];
		expect(locked([...ended, ...lapsed()], 3)).toEqual(["m10", "m14"]);
		expect(locked(ended, 0)).toEqual([]);
	});

	test("the same creation time goes by id, whatever order they come in", () => {
		const same = ["d", "b", "a", "c"].map((id) => goal(id, 1));
		expect(locked(same, 3)).toEqual(["d"]);
		expect(locked([...same].reverse(), 3)).toEqual(["d"]);
	});

	test("a limit of 0 locks every active Goal", () => {
		expect(locked(lapsed([1]), 0)).toEqual(["m1", "m10", "m14", "m2", "m3"]);
	});

	test("leaves the list it is given as it was", () => {
		const goals = [...lapsed()].reverse();
		const before = goals.map((each) => each.id);
		lockedGoalIds(goals, 3);
		expect(goals.map((each) => each.id)).toEqual(before);
	});

	test("for every choice and limit, exactly the limit stays editable and picks come first", () => {
		for (let mask = 0; mask < 2 ** MONTHS.length; mask++) {
			const picked = MONTHS.filter((_, bit) => mask & (1 << bit));
			for (let limit = 0; limit <= 6; limit++) {
				const ids = lockedGoalIds(lapsed(picked), limit);
				expect(ids.size).toBe(Math.max(0, MONTHS.length - limit));
				const lockedPicks = picked.filter((month) => ids.has(`m${month}`));
				expect(lockedPicks).toHaveLength(Math.max(0, picked.length - limit));
			}
		}
	});
});

describe("whether the banner asks for a choice (BR-F06-15)", () => {
	const EARLY = "2026-10-01T00:00:00.000Z";
	const LATE = "2026-11-01T00:00:00.000Z";
	test.each([
		["nothing locked, no choice", 0, null, null, false],
		["nothing locked after a lapse", 0, null, LATE, false],
		["locked, never chosen, no plan record", 2, null, null, true],
		["locked, never chosen, lapsed", 1, null, LATE, true],
		["chosen, no plan record", 2, EARLY, null, false],
		["chosen after the lapse", 2, LATE, EARLY, false],
		["chosen at the very instant of the lapse", 2, LATE, LATE, false],
		["chosen before a second lapse", 2, EARLY, LATE, true],
	])("%s", (_label, lockedCount, goalsChosenAt, lapseSeenAt, expected) => {
		expect(needsChoice({ lockedCount, goalsChosenAt, lapseSeenAt })).toBe(
			expected,
		);
	});

	test("compares instants, not their text", () => {
		expect(
			needsChoice({
				lockedCount: 1,
				goalsChosenAt: "2026-11-01T05:00:00.000+05:30",
				lapseSeenAt: "2026-11-01T00:00:00.000Z",
			}),
		).toBe(true);
	});
});

describe("a choice of editable Goals (BR-F06-13)", () => {
	const ACTIVE = ["a", "b", "c", "d", "e"];
	const EXACTLY = "Choose exactly 3 Goals.";

	test("takes exactly the limit, in any order", () => {
		expect(choiceIssue(["a", "b", "c"], ACTIVE, 3)).toBeNull();
		expect(choiceIssue(["e", "a", "c"], ACTIVE, 3)).toBeNull();
	});

	test.each([
		["none", []],
		["too few", ["a", "b"]],
		["too many", ["a", "b", "c", "d"]],
		["one twice", ["a", "b", "b"]],
		["one twice beside the right number", ["a", "b", "c", "c"]],
		["one that is not an active Goal", ["a", "b", "z"]],
	])("refuses %s", (_label, chosen) => {
		expect(choiceIssue(chosen, ACTIVE, 3)).toBe(EXACTLY);
	});

	test("there is nothing to choose without locks, even with a right-looking choice", () => {
		const nothing = "Every Goal is editable, so there's nothing to choose.";
		expect(choiceIssue(["a", "b", "c"], ACTIVE, null)).toBe(nothing);
		expect(choiceIssue(["a", "b", "c"], ["a", "b", "c"], 3)).toBe(nothing);
		expect(choiceIssue([], [], 3)).toBe(nothing);
	});

	test("one Goal is not plural", () => {
		expect(choiceIssue([], ["a", "b"], 1)).toBe("Choose exactly 1 Goal.");
	});
});
