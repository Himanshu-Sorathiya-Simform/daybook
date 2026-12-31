import { describe, expect, test } from "vitest";

import { isUnder, QUERY_ROOTS } from "@/lib/api/query-keys";
import { dashboardKeys, layoutKeys } from "../keys";

describe("dashboardKeys (STATE-5, D-295)", () => {
	const every = [
		dashboardKeys.all,
		dashboardKeys.month("2026-10"),
		dashboardKeys.month("2026-11"),
		dashboardKeys.day("2026-10-12"),
		dashboardKeys.day(null),
	];

	test("the root is the Dashboard area's", () => {
		expect(dashboardKeys.all).toEqual([QUERY_ROOTS.dashboard]);
	});

	test("every key sits under the root, so one invalidation refreshes every month and the open popover", () => {
		for (const key of every) {
			expect(isUnder(key, QUERY_ROOTS.dashboard)).toBe(true);
		}
	});

	test("no Dashboard key sits under another area's root, nor the saved views'", () => {
		for (const key of every) {
			expect(isUnder(key, QUERY_ROOTS.layout)).toBe(false);
			expect(isUnder(key, QUERY_ROOTS.transactions)).toBe(false);
			expect(isUnder(key, QUERY_ROOTS.budgets)).toBe(false);
			expect(isUnder(key, QUERY_ROOTS.subscriptions)).toBe(false);
		}
	});

	test("the kinds of read never share a key", () => {
		const hashes = every.map((key) => JSON.stringify(key));
		expect(new Set(hashes).size).toBe(hashes.length);
	});

	test("the same month makes the same key, another month another", () => {
		expect(dashboardKeys.month("2026-10")).toEqual(
			dashboardKeys.month("2026-10"),
		);
		expect(dashboardKeys.month("2026-10")).not.toEqual(
			dashboardKeys.month("2026-11"),
		);
		expect(dashboardKeys.month("2026-10")).not.toEqual(
			dashboardKeys.month("2025-10"),
		);
	});

	test("a month and a day with the same text never share a key", () => {
		expect(dashboardKeys.month("2026-10")).not.toEqual(
			dashboardKeys.day("2026-10"),
		);
	});

	test("the same day makes the same key, another day another", () => {
		expect(dashboardKeys.day("2026-10-12")).toEqual(
			dashboardKeys.day("2026-10-12"),
		);
		expect(dashboardKeys.day("2026-10-12")).not.toEqual(
			dashboardKeys.day("2026-10-13"),
		);
	});

	test("a read still waiting for a date never matches a real day's", () => {
		expect(dashboardKeys.day(null)).not.toEqual(dashboardKeys.day("null"));
		expect(dashboardKeys.day(null)).not.toEqual(dashboardKeys.day(""));
	});
});

describe("layoutKeys (STATE-5)", () => {
	test("the root is the saved views' own", () => {
		expect(layoutKeys.all).toEqual([QUERY_ROOTS.layout]);
		expect(layoutKeys.views()).toEqual([QUERY_ROOTS.layout, "views"]);
	});

	test("the views key sits under its root and under no other area's", () => {
		expect(isUnder(layoutKeys.views(), QUERY_ROOTS.layout)).toBe(true);
		expect(isUnder(layoutKeys.views(), QUERY_ROOTS.dashboard)).toBe(false);
	});

	test("a Dashboard invalidation never reaches the views", () => {
		expect(isUnder(layoutKeys.views(), dashboardKeys.all[0])).toBe(false);
	});
});

test("each key says which kind of read it is", () => {
	expect(dashboardKeys.month("2026-10")).toEqual([
		QUERY_ROOTS.dashboard,
		"month",
		"2026-10",
	]);
	expect(dashboardKeys.day("2026-10-12")).toEqual([
		QUERY_ROOTS.dashboard,
		"day",
		"2026-10-12",
	]);
});
