// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readDashboardQuery } from "@/server/dal/dashboard/query";
import { DASHBOARD_PAGE, dashboardHref, readDashboardMonth } from "../url";

const CURRENT = "2026-11";
const read = (search: string) =>
	readDashboardMonth(new URLSearchParams(search), CURRENT);

describe("readDashboardMonth (BR-F08-01)", () => {
	test("no month is the current month, valid", () => {
		expect(read("")).toEqual({ month: CURRENT, invalid: false });
	});

	test("other parameters never matter", () => {
		expect(read("view=x&cat=food")).toEqual({ month: CURRENT, invalid: false });
		expect(read("view=x&month=2026-10")).toEqual({
			month: "2026-10",
			invalid: false,
		});
	});

	// D-458: an empty value counts as absent.
	test("an empty month counts as absent", () => {
		expect(read("month=")).toEqual({ month: CURRENT, invalid: false });
	});

	test.each([
		["the current month", "2026-11"],
		["last month", "2026-10"],
		["the first month of the data", "2026-09"],
		["the first month the API accepts", "2000-01"],
		["a leap-year February", "2024-02"],
		["December", "2025-12"],
	])("%s is shown as it is", (_what, month) => {
		expect(read(`month=${month}`)).toEqual({ month, invalid: false });
	});

	// D-645: before the first Transaction is valid; the page can't know where that is.
	test("a month before the first Transaction is valid, with zero figures", () => {
		expect(read("month=2026-08")).toEqual({ month: "2026-08", invalid: false });
		expect(read("month=2010-05")).toEqual({ month: "2010-05", invalid: false });
	});

	test.each([
		["the next month", "2026-12"],
		["a far future month", "2099-12"],
		["the month before 2000", "1999-12"],
		["month 13", "2026-13"],
		["month 00", "2026-00"],
		["a word", "oct"],
		["a month with one digit", "2026-1"],
		["a date", "2026-10-01"],
		["a year alone", "2026"],
		["a slash", "2026/10"],
		["padding", " 2026-10"],
		["trailing text", "2026-10x"],
		["a negative year", "-2026-10"],
		["full-width digits", "２０２６-１０"],
	])("%s is invalid and falls back to the current month", (_what, raw) => {
		expect(read(`month=${encodeURIComponent(raw)}`)).toEqual({
			month: CURRENT,
			invalid: true,
		});
	});

	test("a repeated month is invalid, even the same month twice", () => {
		expect(read("month=2026-10&month=2026-09")).toEqual({
			month: CURRENT,
			invalid: true,
		});
		expect(read("month=2026-10&month=2026-10")).toEqual({
			month: CURRENT,
			invalid: true,
		});
	});

	test("a repeated month is invalid when one is empty too, as the API reads it", () => {
		expect(read("month=&month=2026-10")).toEqual({
			month: CURRENT,
			invalid: true,
		});
		expect(read("month=&month=")).toEqual({ month: CURRENT, invalid: true });
	});

	test("the current month moves the range: in December, November is past and December is current", () => {
		const december = (search: string) =>
			readDashboardMonth(new URLSearchParams(search), "2026-12");
		expect(december("month=2026-12")).toEqual({
			month: "2026-12",
			invalid: false,
		});
		expect(december("month=2026-11")).toEqual({
			month: "2026-11",
			invalid: false,
		});
		expect(december("month=2027-01")).toEqual({
			month: "2026-12",
			invalid: true,
		});
	});
});

// The server render and the browser read a link by one rule, and the API accepts what the page
// asks for: every link the page calls valid is one `GET /api/dashboard` answers, and every
// invalid one is one it refuses with a 400.
describe("the page and the API read a link the same way (BR-F08-01)", () => {
	const TODAY = "2026-11-02";
	const LINKS = [
		"",
		"month=",
		"month=2026-11",
		"month=2026-10",
		"month=2026-08",
		"month=2000-01",
		"month=1999-12",
		"month=2026-12",
		"month=2099-12",
		"month=2026-13",
		"month=2026-00",
		"month=oct",
		"month=2026-1",
		"month=2026-10-01",
		"month=%202026-10",
		"month=2026-10&month=2026-10",
		"month=&month=",
		"month=&month=2026-10",
		"month=2026-10&other=1",
	];

	test.each(LINKS)("%j", (search) => {
		const params = new URLSearchParams(search);
		const page = readDashboardMonth(params, "2026-11");
		if (page.invalid) {
			expect(() => readDashboardQuery(params, TODAY)).toThrow();
		} else {
			expect(readDashboardQuery(params, TODAY)).toBe(page.month);
		}
	});
});

describe("dashboardHref (BR-F08-01)", () => {
	test("the current month is the page with no month, so the link keeps meaning now", () => {
		expect(dashboardHref(CURRENT, CURRENT)).toBe(DASHBOARD_PAGE);
		expect(DASHBOARD_PAGE).toBe("/dashboard");
	});

	test("another month names itself", () => {
		expect(dashboardHref("2026-10", CURRENT)).toBe("/dashboard?month=2026-10");
		expect(dashboardHref("2000-01", CURRENT)).toBe("/dashboard?month=2000-01");
	});

	test("the link it makes reads back as the same month", () => {
		for (const month of ["2026-10", "2026-11", "2025-12", "2026-08"]) {
			const query = new URL(dashboardHref(month, CURRENT), "https://x.test")
				.searchParams;
			expect(readDashboardMonth(query, CURRENT)).toEqual({
				month,
				invalid: false,
			});
		}
	});
});
