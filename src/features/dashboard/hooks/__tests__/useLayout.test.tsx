import { waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { dashboardKeys } from "../../lib/keys";
import { layoutKeys } from "../../lib/keys";
import { layoutAnswer } from "../../lib/__tests__/fixtures";
import { useLayout } from "../useLayout";
import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";

const network = testNetwork();

describe("useLayout (BR-F08-22)", () => {
	test("reads the live views and caches them under the saved views' key", async () => {
		const answer = layoutAnswer();
		const seen = route(network, "get", "/api/layout", () => ok(answer));
		const { result, queryClient } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toEqual(answer);
		expect(result.current.data?.views[0]?.name).toBe("Budget watch");
		expect(seen.map((call) => call.path)).toEqual(["/api/layout"]);
		expect(queryClient.getQueryData(layoutKeys.views())).toEqual(answer);
	});

	test("a user with no views of their own reads an empty list, Overview being in code", async () => {
		route(network, "get", "/api/layout", () => ok(layoutAnswer([])));
		const { result } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toEqual({ views: [] });
	});

	test("a failure is an error with no data", async () => {
		route(network, "get", "/api/layout", () => refuse(500, "internal"));
		const { result } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.data).toBeUndefined();
	});

	test.each([401, 403])("a %s is an error", async (status) => {
		route(network, "get", "/api/layout", () => refuse(status, "unauthorized"));
		const { result } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ status });
	});

	// F08 section 12: a finance write refreshes the Dashboard's figures, never the views.
	test("invalidating the Dashboard's figures leaves the views alone", async () => {
		const seen = route(network, "get", "/api/layout", () => ok(layoutAnswer()));
		const { result, queryClient } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		expect(seen).toHaveLength(1);
	});

	test("invalidating the saved views refetches them", async () => {
		const seen = route(network, "get", "/api/layout", () => ok(layoutAnswer()));
		const { result, queryClient } = renderHookInApp(() => useLayout());
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		await queryClient.invalidateQueries({ queryKey: layoutKeys.all });
		expect(seen).toHaveLength(2);
	});
});
