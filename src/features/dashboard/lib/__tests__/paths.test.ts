// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readListQuery } from "@/server/dal/transactions/query";
import { readDashboardQuery } from "@/server/dal/dashboard/query";
import { dashboardPath, DAY_ROWS, dayPath, LAYOUT_PATH } from "../paths";

const search = (path: string) => new URL(path, "https://daybook.test").searchParams;

describe("the Dashboard and layout routes (F08 section 11)", () => {
	test("the views read and write share one path", () => {
		expect(LAYOUT_PATH).toBe("/api/layout");
	});

	test.each(["2026-10", "2026-11", "2000-01", "2099-12"] as const)(
		"the month %s is written as the month parameter",
		(month) => {
			expect(dashboardPath(month)).toBe(`/api/dashboard?month=${month}`);
		},
	);

	// BR-F08-01: the API refuses a month it cannot read with a 400, so a written path must pass.
	test.each(["2026-10", "2026-11", "2000-01"] as const)(
		"the API reads the path for %s as that month",
		(month) => {
			const query = search(dashboardPath(month));
			expect(readDashboardQuery(query, "2026-11-02")).toBe(month);
		},
	);
});

describe("dayPath (BR-F08-31)", () => {
	test("asks for the one day, from and to, and the popover's rows", () => {
		expect(dayPath("2026-10-12")).toBe(
			"/api/transactions?from=2026-10-12&to=2026-10-12&limit=4",
		);
	});

	test("the popover lists 4 rows", () => {
		expect(DAY_ROWS).toBe(4);
	});

	test("the API's list reader reads it as that day, newest first, in day groups, 4 rows", () => {
		const { filter, list, limit, cursor } = readListQuery(
			search(dayPath("2026-10-12")),
			"INR",
		);
		expect(filter).toEqual({ from: "2026-10-12", to: "2026-10-12" });
		expect(list).toEqual({ sort: "date", dir: "desc", group: "day" });
		expect(limit).toBe(4);
		expect(cursor).toBeUndefined();
	});

	test.each([
		"2026-10-01",
		"2026-10-31",
		"2024-02-29",
		"2026-01-01",
		"2026-12-31",
	])(
		"the API reads %s as a one-day range, so the popover's totals are the day's",
		(day) => {
			const { filter } = readListQuery(search(dayPath(day)), "INR");
			expect(filter).toEqual({ from: day, to: day });
		},
	);

	test("filters no amount, so no currency parameter is needed", () => {
		const path = dayPath("2026-10-12");
		expect(path).not.toContain("min=");
		expect(path).not.toContain("max=");
		expect(path).not.toContain("currency");
	});

	test("never names a group, so the day group's totals are the default's (BR-F03-55)", () => {
		expect(dayPath("2026-10-12")).not.toContain("group=");
	});

	test("a date is encoded, so it can never add a parameter", () => {
		const path = dayPath("2026-10-12&limit=100");
		expect(path).toBe(
			"/api/transactions?from=2026-10-12%26limit%3D100&to=2026-10-12%26limit%3D100&limit=4",
		);
		expect(search(path).getAll("limit")).toEqual(["4"]);
	});
});
