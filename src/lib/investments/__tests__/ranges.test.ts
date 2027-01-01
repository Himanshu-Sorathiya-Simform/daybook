import { describe, expect, test } from "vitest";

import {
	DEFAULT_RANGE,
	ORIGIN_DATE,
	type Range,
	RANGES,
	resolveDates,
} from "../ranges";

const FIRST = "2024-09-05";
const trailing = (range: Range, today: string, first: string | null = FIRST) =>
	resolveDates({ range }, today, first);

test("the ranges run from the shortest to all, and a year is the default", () => {
	expect(RANGES).toEqual(["1m", "3m", "6m", "ytd", "1y", "all"]);
	expect(DEFAULT_RANGE).toBe("1y");
	expect(ORIGIN_DATE).toBe("2020-01-01");
});

describe("a trailing range (BR-F07-15)", () => {
	// AC-F07-12: the table of BR-F07-15, on the last day of a month.
	test.each([
		["1m", "2027-03-01"],
		["3m", "2027-01-01"],
		["6m", "2026-10-01"],
		["ytd", "2027-01-01"],
		["1y", "2026-04-01"],
		["all", FIRST],
	] as const)("%s on 2027-03-31 starts on %s and ends today", (range, from) => {
		expect(trailing(range, "2027-03-31")).toEqual({ from, to: "2027-03-31" });
	});

	test.each([
		["1m", "2026-10-03"],
		["3m", "2026-08-03"],
		["6m", "2026-05-03"],
		["ytd", "2026-01-01"],
		["1y", "2025-11-03"],
		["all", FIRST],
	] as const)("%s on the golden day starts on %s", (range, from) => {
		expect(trailing(range, "2026-11-02")).toEqual({ from, to: "2026-11-02" });
	});

	test.each<[Range, string, string]>([
		// 31 August minus 6 months clamps to 28 February.
		["6m", "2026-08-31", "2026-03-01"],
		// ... and to 29 February in a leap year.
		["6m", "2028-08-31", "2028-03-01"],
		["1m", "2026-03-30", "2026-03-01"],
		["1m", "2026-03-28", "2026-03-01"],
		["1m", "2026-03-27", "2026-02-28"],
		// 29 February has no day a year before.
		["1y", "2028-02-29", "2027-03-01"],
		["1y", "2029-02-28", "2028-02-29"],
		["1m", "2027-01-15", "2026-12-16"],
		["3m", "2027-01-31", "2026-11-01"],
	])("%s on %s starts on %s", (range, today, from) => {
		expect(trailing(range, today)?.from).toBe(from);
	});

	test("this year is one day on 1 January, and the whole year on 31 December", () => {
		expect(trailing("ytd", "2027-01-01")).toEqual({
			from: "2027-01-01",
			to: "2027-01-01",
		});
		expect(trailing("ytd", "2026-12-31")?.from).toBe("2026-01-01");
	});

	test("all is today alone without a trade (BR-F07-29)", () => {
		expect(trailing("all", "2026-11-02", null)).toEqual({
			from: "2026-11-02",
			to: "2026-11-02",
		});
	});

	test("the other ranges don't look at the first trade", () => {
		for (const range of RANGES.filter((each) => each !== "all"))
			expect(trailing(range, "2026-11-02", null), range).toEqual(
				trailing(range, "2026-11-02", "2026-10-31"),
			);
	});
});

describe("two days (BR-F07-15, F07 section 11)", () => {
	const TODAY = "2026-11-02";
	const between = (from: string, to: string) =>
		resolveDates({ from, to }, TODAY, FIRST);

	test("are kept as they are", () => {
		expect(between("2026-10-01", "2026-10-31")).toEqual({
			from: "2026-10-01",
			to: "2026-10-31",
		});
	});

	test("may be one day, today, or before the first trade", () => {
		for (const day of ["2026-10-15", TODAY, "2021-06-01", ORIGIN_DATE])
			expect(between(day, day)).toEqual({ from: day, to: day });
	});

	// AC-F07-12
	test("an end after today counts as today", () => {
		expect(between("2026-10-01", "2026-11-03")?.to).toBe(TODAY);
		expect(between("2026-10-01", "2099-12-31")?.to).toBe(TODAY);
	});

	// AC-F07-13
	test("a start before the origin counts as the origin", () => {
		expect(between("2019-06-01", "2026-10-31")?.from).toBe("2020-01-01");
		expect(between("2019-12-31", "2020-01-01")).toEqual({
			from: "2020-01-01",
			to: "2020-01-01",
		});
	});

	test("a start after the end is no range", () => {
		expect(between("2026-10-31", "2026-10-30")).toBeNull();
		// Only after the end was cut to today.
		expect(between("2026-11-03", "2026-11-04")).toBeNull();
		// Only after the start was moved to the origin.
		expect(between("2018-01-01", "2019-12-31")).toBeNull();
	});
});
