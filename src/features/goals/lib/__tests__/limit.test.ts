import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { isAtLimit, leavesPlace, limitRows, makeRoomText } from "../limit";

const f = GOLDEN_FORMATS;
const goal = (id: string, item: Partial<GoalItem> = {}): GoalItem =>
	goalItem("vacation", { item: { id, name: id, ...item } });

test.each([
	[2, 3, false],
	[3, 3, true],
	[5, 3, true],
	[0, 0, true],
	[50, null, false],
])("%i active on a limit of %s: at the limit is %s", (activeCount, limit, at) => {
	expect(isAtLimit({ activeCount, limit })).toBe(at);
});

describe("whether a place is left once a Goal ended (BR-F06-31)", () => {
	const listOf = (
		active: number,
		limit: number | null,
		more: GoalItem[] = [],
	) => ({
		items: [
			...Array.from({ length: active }, (_, index) => goal(`g${index}`)),
			...more,
		],
		summary: { ...summary, limit },
	});
	const summary = {
		activeCount: 0,
		limit: 3 as number | null,
		lockedCount: 0,
		needsChoice: false,
		savedMinor: 0,
		unallocatedAllTimeMinor: 0,
		netSavingsAllTimeMinor: 0,
		toGoals: { thisMonthMinor: 0, lastMonthMinor: 0 },
		keptMonthlyMinor: null,
		spentMonthlyMinor: null,
	};

	test.each([
		[2, 3, true],
		[3, 3, true],
		[4, 3, false],
		[5, 3, false],
		[1, 1, true],
		[2, 1, false],
		[50, null, true],
	])("%i active, a limit of %s: %s", (active, limit, left) => {
		expect(leavesPlace(listOf(active, limit), "g0")).toBe(left);
	});

	test("it is the same once the list has the Goal as ended", () => {
		const ended = goal("done", { state: "archived" });
		expect(leavesPlace(listOf(2, 3, [ended]), "done")).toBe(true);
		expect(leavesPlace(listOf(3, 3, [ended]), "done")).toBe(false);
	});

	test("completed and archived Goals take no place", () => {
		const more = [
			goal("a", { state: "completed" }),
			goal("b", { state: "archived" }),
		];
		expect(leavesPlace(listOf(3, 3, more), "g0")).toBe(true);
	});
});

describe("the popover's line (BR-F06-30, D-701, AC-F06-36)", () => {
	test.each([
		[3, 3, "Complete or archive one to make room:"],
		[4, 3, "Complete or archive 2 to make room:"],
		[5, 3, "Complete or archive 3 to make room:"],
		[1, 1, "Complete or archive one to make room:"],
		// The page is behind the refusal that opened it.
		[2, 3, "Complete or archive one to make room:"],
		[0, 3, "Complete or archive one to make room:"],
	])("%i active, a limit of %i", (activeCount, limit, text) => {
		expect(makeRoomText({ activeCount, limit }, null)).toBe(text);
	});

	test("for Reopen it names the Goal and no number", () => {
		expect(makeRoomText({ activeCount: 5, limit: 3 }, "Vacation")).toBe(
			"To reopen Vacation, make room first:",
		);
	});
});

describe("the popover's Goals (BR-F06-30)", () => {
	const read = (items: GoalItem[]) =>
		limitRows(items, f).map(
			({ goal: { name }, detail, action }) => `${name}: ${detail}: ${action}`,
		);

	test("reached first, then nothing added, then the least recently added to", () => {
		expect(
			read([
				goal("new", { lastAddedOn: "2026-10-15" }),
				goal("never", { lastAddedOn: null }),
				goal("lastYear", { lastAddedOn: "2025-12-31" }),
				goal("old", { lastAddedOn: "2026-10-02" }),
				goal("done", {
					paceStatus: "reached",
					lastAddedOn: "2026-10-31",
				}),
			]),
		).toEqual([
			"done: Reached its target: complete",
			"never: Nothing added yet: archive",
			"lastYear: Last added 31 Dec 2025: archive",
			"old: Last added 2 Oct: archive",
			"new: Last added 15 Oct: archive",
		]);
	});

	test("ties keep the page's order, and several that reached it go by their last amount", () => {
		expect(
			read([
				goal("b"),
				goal("a"),
				goal("late", { paceStatus: "reached", lastAddedOn: "2026-10-02" }),
				goal("early", { paceStatus: "reached", lastAddedOn: "2026-09-02" }),
			]).map((row) => row.split(":")[0]),
		).toEqual(["early", "late", "b", "a"]);
	});

	test("a locked Goal that reached its target can only be archived (AC-F06-36)", () => {
		expect(
			read([goal("done", { paceStatus: "reached", locked: true })]),
		).toEqual(["done: Reached its target: archive"]);
	});

	test("ended Goals are left out, and the list it is given is not reordered", () => {
		const items = [
			goal("z", { lastAddedOn: "2026-10-15" }),
			goal("c", { state: "completed", paceStatus: null }),
			goal("d", { state: "archived", paceStatus: null }),
			goal("y", { lastAddedOn: "2026-10-01" }),
		];
		expect(read(items).map((row) => row[0])).toEqual(["y", "z"]);
		expect(items.map(({ id }) => id)).toEqual(["z", "c", "d", "y"]);
	});
});
