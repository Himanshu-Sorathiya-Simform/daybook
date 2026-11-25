import { waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { dashboardKeys } from "../../lib/keys";
import { amazonCharge, dayAnswer } from "../../lib/__tests__/fixtures";
import { useDayTransactions } from "../useDayTransactions";
import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";

const network = testNetwork();

describe("useDayTransactions (BR-F08-31)", () => {
	// AC-F08-16: 12 October holds Amazon Prime's charge, Out 1,499.00.
	test("reads the day's rows and totals and caches them under that day", async () => {
		const answer = dayAnswer();
		const seen = route(network, "get", "/api/transactions", () => ok(answer));
		const { result, queryClient } = renderHookInApp(() =>
			useDayTransactions("2026-10-12"),
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data?.items).toEqual([amazonCharge()]);
		expect(result.current.data?.groups[0]?.outMinor).toBe(149900);
		expect(seen[0]?.path).toBe(
			"/api/transactions?from=2026-10-12&to=2026-10-12&limit=4",
		);
		expect(queryClient.getQueryData(dashboardKeys.day("2026-10-12"))).toEqual(
			answer,
		);
	});

	test("with no day selected it reads nothing and is idle", () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const { result } = renderHookInApp(() => useDayTransactions(null));
		expect(seen).toHaveLength(0);
		expect(result.current.fetchStatus).toBe("idle");
		expect(result.current.data).toBeUndefined();
	});

	test("reads once a day is selected and nothing more when it is cleared", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const { result, rerender } = renderHookInApp(
			({ date }) => useDayTransactions(date),
			{ initialProps: { date: null as string | null } },
		);
		expect(seen).toHaveLength(0);
		rerender({ date: "2026-10-12" });
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		rerender({ date: null });
		expect(result.current.fetchStatus).toBe("idle");
		expect(seen).toHaveLength(1);
	});

	test("moving to the next day reads it and keeps the first day's answer cached", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const { result, rerender, queryClient } = renderHookInApp(
			({ date }) => useDayTransactions(date),
			{ initialProps: { date: "2026-10-12" as string | null } },
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		rerender({ date: "2026-10-13" });
		await waitFor(() => expect(seen).toHaveLength(2));
		expect(seen[1]?.path).toBe(
			"/api/transactions?from=2026-10-13&to=2026-10-13&limit=4",
		);
		expect(
			queryClient.getQueryData(dashboardKeys.day("2026-10-12")),
		).toBeDefined();
	});

	test("coming back to a cached day does not read it again while it is fresh", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const { result, rerender } = renderHookInApp(
			({ date }) => useDayTransactions(date),
			{ initialProps: { date: "2026-10-12" as string | null } },
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		rerender({ date: null });
		rerender({ date: "2026-10-12" });
		await waitFor(() => expect(result.current.data).toBeDefined());
		expect(seen).toHaveLength(1);
	});

	test("a day with no rows reads as no rows and no totals", async () => {
		route(network, "get", "/api/transactions", () => ok(dayAnswer([])));
		const { result } = renderHookInApp(() => useDayTransactions("2026-10-02"));
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(result.current.data?.items).toEqual([]);
		expect(result.current.data?.groups).toEqual([]);
	});

	test("a failure is an error with no data", async () => {
		route(network, "get", "/api/transactions", () => refuse(500, "internal"));
		const { result } = renderHookInApp(() => useDayTransactions("2026-10-12"));
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.data).toBeUndefined();
	});

	// D-295: a finance write refreshes the open popover with the figures beside it.
	test("invalidating the Dashboard root refetches the open day", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const { result, queryClient } = renderHookInApp(() =>
			useDayTransactions("2026-10-12"),
		);
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		expect(seen).toHaveLength(2);
	});
});
