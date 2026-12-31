import { act, waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { goalKeys } from "@/lib/api/goals";
import { GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import { useGoals } from "../useGoals";
import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testClient,
	testNetwork,
} from "./helpers";

const network = testNetwork();

describe("useGoals (F06 section 11)", () => {
	test("reads the list once for every reader and caches it", async () => {
		const seen = route(network, "get", "/api/goals", () => ok(GOLDEN_GOAL_LIST));
		const queryClient = testClient();
		// The page and the Transactions panel (D-696).
		const page = renderHookInApp(() => useGoals(), { queryClient });
		const panel = renderHookInApp(() => useGoals(), { queryClient });
		await waitFor(() => expect(page.result.current.isSuccess).toBe(true));
		await waitFor(() => expect(panel.result.current.isSuccess).toBe(true));
		expect(seen.map((each) => each.path)).toEqual(["/api/goals"]);
		expect(page.result.current.data).toEqual(GOLDEN_GOAL_LIST);
		expect(queryClient.getQueryData(goalKeys.list())).toEqual(GOLDEN_GOAL_LIST);
	});

	test("asks nothing while it is not enabled, and answers what the cache holds", async () => {
		const seen = route(network, "get", "/api/goals", () => ok(GOLDEN_GOAL_LIST));
		const queryClient = testClient();
		const { result, rerender } = renderHookInApp(
			() => useGoals({ enabled: false }),
			{ queryClient },
		);
		expect(result.current.data).toBeUndefined();
		act(() => {
			queryClient.setQueryData(goalKeys.list(), GOLDEN_GOAL_LIST);
		});
		rerender();
		expect(result.current.data).toEqual(GOLDEN_GOAL_LIST);
		expect(seen).toHaveLength(0);
	});

	test("a user with no Goals is a success, not an error", async () => {
		route(network, "get", "/api/goals", () =>
			ok({ ...GOLDEN_GOAL_LIST, items: [] }),
		);
		const { result } = renderHookInApp(() => useGoals());
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data?.items).toEqual([]);
	});

	test.each([
		[500, "internal"],
		[403, "profile_required"],
	] as const)("a %i is an error, never an empty list", async (status, code) => {
		route(network, "get", "/api/goals", () => refuse(status, code));
		const { result } = renderHookInApp(() => useGoals());
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code });
		expect(result.current.data).toBeUndefined();
	});
});
