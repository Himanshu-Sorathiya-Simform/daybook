import { act, waitFor } from "@testing-library/react";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";

import { goalKeys } from "@/lib/api/goals";
import { GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import { VACATION } from "../../lib/__tests__/fixtures";
import { useFilterNames } from "../useFilterNames";
import { ok, refuse, renderHookInApp, route, testClient } from "./helpers";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => network.resetHandlers());
afterAll(() => network.close());

const subscriptions = () =>
	route(network, "get", "/api/subscriptions", () =>
		ok({ items: [{ id: "a", name: "Netflix" }] }),
	);
const goals = () => route(network, "get", "/api/goals", () => ok(GOLDEN_GOAL_LIST));
const NONE = { subscription: null, goal: null };

describe("useFilterNames (D-541)", () => {
	test("asks nothing with neither filter on", async () => {
		const reads = [subscriptions(), goals()];
		const { result } = renderHookInApp(() => useFilterNames({}));
		await act(async () => {});
		expect(reads.map((each) => each.length)).toEqual([0, 0]);
		expect(result.current).toEqual(NONE);
	});

	test("a goal filter reads the Goals alone, and names the Goal", async () => {
		const [subs, list] = [subscriptions(), goals()];
		const { result } = renderHookInApp(() =>
			useFilterNames({ goal: VACATION.id }),
		);
		expect(result.current).toEqual(NONE);
		await waitFor(() =>
			expect(result.current).toEqual({ ...NONE, goal: "Vacation" }),
		);
		expect(list).toHaveLength(1);
		expect(subs).toHaveLength(0);
	});

	test("a sub filter reads the Subscriptions alone, and names the Subscription", async () => {
		const [subs, list] = [subscriptions(), goals()];
		const { result } = renderHookInApp(() => useFilterNames({ sub: "a" }));
		await waitFor(() =>
			expect(result.current).toEqual({ ...NONE, subscription: "Netflix" }),
		);
		expect(subs).toHaveLength(1);
		expect(list).toHaveLength(0);
	});

	test("both filters name both", async () => {
		subscriptions();
		goals();
		const { result } = renderHookInApp(() =>
			useFilterNames({ sub: "a", goal: VACATION.id }),
		);
		await waitFor(() =>
			expect(result.current).toEqual({
				subscription: "Netflix",
				goal: "Vacation",
			}),
		);
	});

	test("ids the lists do not hold, as of a deleted Goal, have no name", async () => {
		const reads = [subscriptions(), goals()];
		const { result, queryClient } = renderHookInApp(() =>
			useFilterNames({ sub: "gone", goal: "gone" }),
		);
		await waitFor(() =>
			expect(reads.map((each) => each.length)).toEqual([1, 1]),
		);
		await waitFor(() => expect(queryClient.isFetching()).toBe(0));
		expect(result.current).toEqual(NONE);
	});

	test("one list that fails leaves the other's name", async () => {
		subscriptions();
		const reads = route(network, "get", "/api/goals", () =>
			refuse(400, "bad_request"),
		);
		const { result } = renderHookInApp(() =>
			useFilterNames({ sub: "a", goal: VACATION.id }),
		);
		await waitFor(() => expect(reads.length).toBeGreaterThan(0));
		await waitFor(() =>
			expect(result.current).toEqual({ subscription: "Netflix", goal: null }),
		);
	});

	// A list another page left in the cache holds every Goal, but names only the filter's.
	test("a cached list names nothing without its filter", () => {
		const queryClient = testClient();
		queryClient.setQueryData(goalKeys.list(), GOLDEN_GOAL_LIST);
		queryClient.setQueryData(["subscriptions", "list"], {
			items: [{ id: "a", name: "Netflix" }],
		});
		const { result } = renderHookInApp(() => useFilterNames({}), {
			queryClient,
		});
		expect(result.current).toEqual(NONE);
	});

	test("follows the filter from one Goal to another without asking again", async () => {
		const list = goals();
		const other = GOLDEN_GOAL_LIST.items[1]!;
		const { result, rerender } = renderHookInApp(
			(goal: string) => useFilterNames({ goal }),
			{ initialProps: VACATION.id },
		);
		await waitFor(() => expect(result.current.goal).toBe("Vacation"));
		rerender(other.id);
		expect(result.current.goal).toBe("Emergency fund");
		expect(list).toHaveLength(1);
	});
});
