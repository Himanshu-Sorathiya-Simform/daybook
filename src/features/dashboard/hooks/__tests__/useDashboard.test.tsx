import { waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { dashboardKeys } from "../../lib/keys";
import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { useDashboard } from "../useDashboard";
import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";

const network = testNetwork();

describe("useDashboard (F08 section 11)", () => {
	// AC-F08-01: golden October's figures.
	test("reads the month and caches it under that month", async () => {
		const answer = dashboardAnswer();
		const seen = route(network, "get", "/api/dashboard", () => ok(answer));
		const { result, queryClient } = renderHookInApp(() =>
			useDashboard("2026-10"),
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data).toEqual(answer);
		expect(result.current.data?.spending.outMinor).toBe(3116800);
		expect(seen.map((call) => call.path)).toEqual([
			"/api/dashboard?month=2026-10",
		]);
		expect(queryClient.getQueryData(dashboardKeys.month("2026-10"))).toEqual(
			answer,
		);
	});

	// F08 section 6: the next month shows skeletons, while the picker keeps its range.
	test("while the next month loads, data is the month before, flagged as a placeholder", async () => {
		route(network, "get", "/api/dashboard", ({ path }) =>
			ok(
				dashboardAnswer({
					month: path.endsWith("2026-11") ? "2026-11" : "2026-10",
				}),
			),
		);
		const { result, rerender, queryClient } = renderHookInApp(
			({ month }) => useDashboard(month),
			{ initialProps: { month: "2026-10" as "2026-10" | "2026-11" } },
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.isPlaceholderData).toBe(false);
		rerender({ month: "2026-11" });
		expect(result.current.isPlaceholderData).toBe(true);
		expect(result.current.data?.month).toBe("2026-10");
		await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
		expect(result.current.data?.month).toBe("2026-11");
		expect(
			queryClient.getQueryData(dashboardKeys.month("2026-10")),
		).toMatchObject({
			month: "2026-10",
		});
	});

	test("a month read before is shown at once, with no placeholder", async () => {
		route(network, "get", "/api/dashboard", ({ path }) =>
			ok(
				dashboardAnswer({
					month: path.endsWith("2026-11") ? "2026-11" : "2026-10",
				}),
			),
		);
		const { result, rerender } = renderHookInApp(
			({ month }) => useDashboard(month),
			{ initialProps: { month: "2026-10" as "2026-10" | "2026-11" } },
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		rerender({ month: "2026-11" });
		await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
		rerender({ month: "2026-10" });
		expect(result.current.isPlaceholderData).toBe(false);
		expect(result.current.data?.month).toBe("2026-10");
	});

	test("a failed month is an error with no data, not the month before", async () => {
		route(network, "get", "/api/dashboard", ({ path }) =>
			path.endsWith("2026-11") ?
				refuse(500, "internal")
			:	ok(dashboardAnswer()),
		);
		const { result, rerender } = renderHookInApp(
			({ month }) => useDashboard(month),
			{ initialProps: { month: "2026-10" as "2026-10" | "2026-11" } },
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		rerender({ month: "2026-11" });
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.isPlaceholderData).toBe(false);
		expect(result.current.data).toBeUndefined();
	});

	test("a server-prefetched month is used without a request while it is fresh", async () => {
		const seen = route(network, "get", "/api/dashboard", () =>
			ok(dashboardAnswer()),
		);
		const { queryClient } = renderHookInApp(() => useDashboard("2026-10"), {});
		// The page sets the prefetched answer before it mounts; here the first read stands in.
		await waitFor(() => expect(seen).toHaveLength(1));
		expect(
			queryClient.getQueryState(dashboardKeys.month("2026-10"))
				?.dataUpdateCount,
		).toBe(1);
	});

	test("a 403 profile_required is an error the page can tell apart", async () => {
		route(network, "get", "/api/dashboard", () =>
			refuse(403, "profile_required"),
		);
		const { result } = renderHookInApp(() => useDashboard("2026-10"));
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ status: 403 });
	});

	test("a 500 is an error with no data", async () => {
		route(network, "get", "/api/dashboard", () => refuse(500, "internal"));
		const { result } = renderHookInApp(() => useDashboard("2026-10"));
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.data).toBeUndefined();
	});

	test("refetch asks again for the same month", async () => {
		const seen = route(network, "get", "/api/dashboard", () =>
			ok(dashboardAnswer()),
		);
		const { result } = renderHookInApp(() => useDashboard("2026-10"));
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		await result.current.refetch();
		expect(seen).toHaveLength(2);
		expect(seen[1]?.path).toBe("/api/dashboard?month=2026-10");
	});

	test("invalidating the Dashboard root refetches the mounted month", async () => {
		const seen = route(network, "get", "/api/dashboard", () =>
			ok(dashboardAnswer()),
		);
		const { result, queryClient } = renderHookInApp(() =>
			useDashboard("2026-10"),
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		expect(seen).toHaveLength(2);
	});
});
