import { describe, expect, test } from "vitest";

import { goalKeys, goalListOptions, GOALS_PATH } from "../goals";
import { isUnder, QUERY_ROOTS } from "../query-keys";

describe("goalKeys (STATE-5)", () => {
	const every = [
		goalKeys.list(),
		goalKeys.transactions("abc"),
		goalKeys.transactions("abd"),
		goalKeys.transactions(null),
		goalKeys.transactions("null"),
	];

	test("every read sits under the Goals root, so one refresh reaches them all", () => {
		for (const key of [goalKeys.all, ...every])
			expect(isUnder(key, QUERY_ROOTS.goals)).toBe(true);
	});

	test("no two reads share a key, a waiting one included", () => {
		expect(new Set(every.map((key) => JSON.stringify(key))).size).toBe(
			every.length,
		);
	});

	test("a Goal's Transactions are kept under its own id", () => {
		expect(goalKeys.transactions("abc")).toEqual([
			"goals",
			"transactions",
			"abc",
		]);
	});

	test("the list is read from /api/goals under its key", () => {
		expect(GOALS_PATH).toBe("/api/goals");
		expect(goalListOptions().queryKey).toEqual(["goals", "list"]);
	});
});
