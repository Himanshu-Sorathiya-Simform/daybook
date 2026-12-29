// @vitest-environment node
import { skipToken } from "@tanstack/react-query";
import { describe, expect, test } from "vitest";

import { goalKeys } from "@/lib/api/goals";
import { readListQuery } from "@/server/dal/transactions/query";
import { GOLDEN_GOALS } from "../../../../../seed/golden";
import { goalTransactionsOptions, goalTransactionsPath } from "../queries";

const ID = GOLDEN_GOALS.vacation.id;
const search = (path: string) => new URL(path, "https://daybook.test").searchParams;

describe("goalTransactionsPath (BR-F06-38)", () => {
	test("asks for the Goal's rows, ungrouped, 100 at a time", () => {
		expect(goalTransactionsPath(ID, null)).toBe(
			`/api/transactions?goal=${ID}&group=none&limit=100`,
		);
	});

	test("the API's own reader takes it as the Goal filter, newest first", () => {
		expect(
			readListQuery(search(goalTransactionsPath(ID, null)), "INR"),
		).toMatchObject({
			filter: { goal: ID },
			list: { sort: "date", dir: "desc", group: "none" },
			limit: 100,
		});
	});

	test("a cursor travels whole", () => {
		const cursor = "a+b/c=&goal=x";
		const query = search(goalTransactionsPath(ID, cursor));
		expect(query.get("cursor")).toBe(cursor);
		expect(query.getAll("goal")).toEqual([ID]);
	});

	test("an id can never add a parameter", () => {
		const query = search(goalTransactionsPath("x&limit=1", null));
		expect(query.get("goal")).toBe("x&limit=1");
		expect(query.getAll("limit")).toEqual(["100"]);
	});
});

describe("goalTransactionsOptions", () => {
	test("is keyed by the Goal, and asks for nothing without one", () => {
		expect(goalTransactionsOptions(ID).queryKey).toEqual(
			goalKeys.transactions(ID),
		);
		expect(goalTransactionsOptions(null).queryFn).toBe(skipToken);
	});
});
