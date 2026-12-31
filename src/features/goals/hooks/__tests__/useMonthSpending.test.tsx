import { expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { useMonthSpending } from "../useMonthSpending";

const network = testNetwork();
const SUMMARY = "/api/transactions/summary";
const setup = (isNeeded = true) =>
	renderHookInApp(
		(needed: boolean) => useMonthSpending("2026-10", "INR", needed),
		{
			initialProps: isNeeded,
		},
	);

test("is loading, then the month's spending", async () => {
	const seen = route(network, "get", SUMMARY, () =>
		ok({ spendingMinor: 3116800, toGoalsMinor: 700000 }),
	);
	const { result } = setup();
	expect(result.current).toBe("loading");
	await vi.waitFor(() => expect(result.current).toBe(3116800));
	expect(seen).toHaveLength(1);
	expect(seen[0]?.path).toContain("from=2026-10-01&to=2026-10-31");
});

test("a read that failed is not known", async () => {
	route(network, "get", SUMMARY, () => refuse(500, "internal"));
	const { result } = setup();
	await vi.waitFor(() => expect(result.current).toBeNull());
});

test("it is asked for only once it is needed", async () => {
	const seen = route(network, "get", SUMMARY, () => ok({ spendingMinor: 5 }));
	const { result, rerender } = setup(false);
	expect(result.current).toBe("loading");
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(seen).toHaveLength(0);
	rerender(true);
	await vi.waitFor(() => expect(result.current).toBe(5));
});
