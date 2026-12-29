import { waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import { GOLDEN_GOALS, GOLDEN_TRANSACTIONS } from "../../../../../seed/golden";
import { useGoalTransactions } from "../useGoalTransactions";

const network = testNetwork();
const VACATION = GOLDEN_GOALS.vacation.id;
const FUND = GOLDEN_GOALS.emergencyFund.id;
const rowsOf = (id: string) =>
	GOLDEN_TRANSACTIONS.filter((row) => row.goalId === id);
const page = (items: readonly unknown[], nextCursor: string | null = null) => ({
	items,
	nextCursor,
	prevCursor: null,
	groups: [],
	order: null,
	currency: "INR",
});

describe("useGoalTransactions (BR-F06-38)", () => {
	test("reads golden Vacation's 3 rows and caches them under it", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(page(rowsOf(VACATION))),
		);
		const { result, queryClient } = renderHookInApp(() =>
			useGoalTransactions(VACATION),
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toHaveLength(3);
		expect(seen.map((each) => each.path)).toEqual([
			`/api/transactions?goal=${VACATION}&group=none&limit=100`,
		]);
		expect(queryClient.getQueryData(goalKeys.transactions(VACATION))).toEqual(
			result.current.data,
		);
	});

	test("reads nothing until there is a Goal, then its rows, then another's", async () => {
		const seen = route(network, "get", "/api/transactions", ({ path }) =>
			ok(page(rowsOf(path.includes(FUND) ? FUND : VACATION))),
		);
		const { result, rerender } = renderHookInApp(
			(id: string | null) => useGoalTransactions(id),
			{ initialProps: null as string | null },
		);
		expect(result.current.fetchStatus).toBe("idle");
		expect(seen).toHaveLength(0);
		rerender(VACATION);
		await waitFor(() => expect(result.current.data).toHaveLength(3));
		rerender(FUND);
		// Never the last Goal's rows under the new one.
		expect(result.current.data).toBeUndefined();
		await waitFor(() => expect(result.current.data).toHaveLength(2));
	});

	test("101 rows are read whole, over two pages", async () => {
		const row = rowsOf(VACATION)[0];
		const seen = route(network, "get", "/api/transactions", (_request, index) =>
			ok(index === 0 ? page(Array(100).fill(row), "more") : page([row])),
		);
		const { result } = renderHookInApp(() => useGoalTransactions(VACATION));
		await waitFor(() => expect(result.current.data).toHaveLength(101));
		expect(seen[1]?.path).toContain("&cursor=more");
	});

	test("a failed second page is an error, never part of the set", async () => {
		route(network, "get", "/api/transactions", (_request, index) =>
			index === 0 ?
				ok(page(rowsOf(VACATION), "more"))
			:	refuse(500, "internal"),
		);
		const { result } = renderHookInApp(() => useGoalTransactions(VACATION));
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.data).toBeUndefined();
	});

	test("a Goal with no Transactions is a success with none", async () => {
		route(network, "get", "/api/transactions", () => ok(page([])));
		const { result } = renderHookInApp(() => useGoalTransactions(VACATION));
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toEqual([]);
	});
});
