import { expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { useMonthsToGoals } from "../useMonthsToGoals";

const network = testNetwork();
const SUMMARY = "/api/transactions/summary";

test("To Goals of each month, in the order given, each as it comes", async () => {
	route(network, "get", SUMMARY, ({ path }) => {
		if (path.includes("from=2026-10")) return ok({ toGoalsMinor: 700000 });
		if (path.includes("from=2026-09")) return refuse(500, "internal");
		return ok({ toGoalsMinor: 0, spendingMinor: 9 });
	});
	const { result } = renderHookInApp(() =>
		useMonthsToGoals(["2026-10", "2026-09", "2026-08"], "INR"),
	);
	expect(result.current).toEqual(["loading", "loading", "loading"]);
	await vi.waitFor(() => expect(result.current).toEqual([700000, null, 0]));
});

test("no months ask for nothing", () => {
	const seen = route(network, "get", SUMMARY, () => ok({}));
	const { result } = renderHookInApp(() => useMonthsToGoals([], "INR"));
	expect(result.current).toEqual([]);
	expect(seen).toHaveLength(0);
});
