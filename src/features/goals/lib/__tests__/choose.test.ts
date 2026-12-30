import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { choosable, chooseDetail, chooseTitle, editableIds } from "../choose";

const made = (id: string, createdAt: string, item: Partial<GoalItem> = {}) =>
	goalItem("vacation", { item: { id, createdAt, ...item } });

const OLD = made("c", "2026-01-05T06:00:00.000Z");
const MIDDLE = made("b", "2026-02-05T06:00:00.000Z", { locked: true });
const NEW = made("a", "2026-03-05T06:00:00.000Z");
const ENDED = [
	made("d", "2025-01-05T06:00:00.000Z", { state: "completed" }),
	made("e", "2025-01-06T06:00:00.000Z", { state: "archived" }),
];

describe("which Goals it lists (BR-F06-40)", () => {
	test("every active one, locked or not, oldest first, whatever the page's order", () => {
		const items = [NEW, ...ENDED, OLD, MIDDLE];
		expect(choosable(items)).toEqual([OLD, MIDDLE, NEW]);
		expect(items[0]).toBe(NEW);
	});

	test("Goals created at the same instant are in the order of their ids", () => {
		const at = "2026-01-05T06:00:00.000Z";
		expect(
			choosable([made("z", at), made("x", at), made("y", at)]).map(
				({ id }) => id,
			),
		).toEqual(["x", "y", "z"]);
	});

	test("the editable ones start checked: no locked and no ended Goal", () => {
		expect(editableIds([NEW, ...ENDED, OLD, MIDDLE])).toEqual(["c", "a"]);
		expect(editableIds([])).toEqual([]);
	});
});

test.each([
	[3, "Choose 3 Goals to keep editable"],
	[1, "Choose 1 Goal to keep editable"],
])("the title with a limit of %s", (limit, title) => {
	expect(chooseTitle(limit)).toBe(title);
});

test.each([
	[
		"last added to this year",
		goalItem("emergencyFund"),
		"₹10,000.00 of ₹1,00,000.00 · last added 2 Oct",
	],
	[
		"last added to in another year",
		goalItem("vacation", { item: { lastAddedOn: "2025-12-31" } }),
		"₹5,000.00 of ₹30,000.00 · last added 31 Dec 2025",
	],
	[
		"never added to",
		goalItem("vacation", {
			money: { progressMinor: 0 },
			item: { lastAddedOn: null },
		}),
		"₹0.00 of ₹30,000.00 · nothing added yet",
	],
])("a Goal %s", (_name, goal, detail) => {
	expect(chooseDetail(goal, GOLDEN_FORMATS)).toBe(detail);
});
