import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { type ConflictFields, conflictRows, withChanges } from "../conflict";

const f = GOLDEN_FORMATS;
const VACATION: ConflictFields = goalItem("vacation");
const rows = (yours: ConflictFields, saved: ConflictFields = VACATION) =>
	conflictRows(yours, saved, f).map(({ label, mine, theirs, differs }) => [
		label,
		mine.text,
		theirs.text,
		differs,
	]);

describe("the conflict view's rows (BR-F06-29)", () => {
	test("five, in order, and none differs from itself", () => {
		expect(rows(VACATION)).toEqual([
			["Name", "Vacation", "Vacation", false],
			["Target", "₹30,000.00", "₹30,000.00", false],
			["Reach it by", "31 Mar 2027", "31 Mar 2027", false],
			["Icon and color", "Plane, teal", "Plane, teal", false],
			["State", "Active", "Active", false],
		]);
	});

	test.each<[Partial<ConflictFields>, string, string, string]>([
		[{ name: "Japan" }, "Name", "Japan", "Vacation"],
		[{ name: "vacation" }, "Name", "vacation", "Vacation"],
		[{ targetMinor: 3000001 }, "Target", "₹30,000.01", "₹30,000.00"],
		[{ targetDate: null }, "Reach it by", "No date", "31 Mar 2027"],
		[{ targetDate: "2028-03-31" }, "Reach it by", "31 Mar 2028", "31 Mar 2027"],
		[{ icon: "car" }, "Icon and color", "Car, teal", "Plane, teal"],
		[{ color: "pink" }, "Icon and color", "Plane, pink", "Plane, teal"],
		[{ state: "archived" }, "State", "Archived", "Active"],
		[{ state: "completed" }, "State", "Completed", "Active"],
	])("%j marks that row alone", (change, label, mine, theirs) => {
		const marked = rows({ ...VACATION, ...change }).filter((row) => row[3]);
		expect(marked).toEqual([[label, mine, theirs, true]]);
	});

	test("only the icon and color row draws one, each side its own", () => {
		const all = conflictRows({ ...VACATION, icon: "car" }, VACATION, f);
		expect(all.filter(({ mine }) => mine.look).map(({ key }) => key)).toEqual([
			"look",
		]);
		expect(all[3]?.mine.look).toEqual({ icon: "car", color: "teal" });
		expect(all[3]?.theirs.look).toEqual({ icon: "plane", color: "teal" });
	});
});

describe("a change over the saved Goal", () => {
	test("what was not sent is the saved value", () => {
		expect(withChanges(VACATION, {})).toEqual({
			name: "Vacation",
			targetMinor: 3000000,
			targetDate: "2027-03-31",
			icon: "plane",
			color: "teal",
			state: "active",
		});
		expect(withChanges(VACATION, { targetDate: undefined }).targetDate).toBe(
			"2027-03-31",
		);
	});

	test("what was sent wins, and null is no date", () => {
		const all = {
			name: "Japan",
			targetMinor: 1,
			targetDate: null,
			icon: "car",
			color: "pink",
			state: "archived",
		} as const;
		expect(withChanges(VACATION, all)).toEqual(all);
	});
});
