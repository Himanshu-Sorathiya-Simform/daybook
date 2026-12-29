import { afterEach, describe, expect, test, vi } from "vitest";

import {
	daysAfter,
	daysInRange,
	isIsoDate,
	monthsBefore,
	msUntilMidnight,
	shiftDays,
	shiftMonths,
	todayIn,
	utcDate,
	weekdayIndex,
} from "../time";

afterEach(() => {
	vi.unstubAllEnvs();
});

// The golden clock (TST-3): 2026-11-02T12:00:00+05:30.
const GOLDEN = new Date("2026-11-02T06:30:00.000Z");

test.each([
	["Asia/Kolkata", "2026-11-02"],
	["UTC", "2026-11-02"],
	["America/Los_Angeles", "2026-11-01"],
	["Pacific/Kiritimati", "2026-11-02"],
])("todayIn %s at the golden clock is %s", (zone, expected) => {
	expect(todayIn(zone, GOLDEN)).toBe(expected);
});

test("a zone ahead of UTC has already reached the next day", () => {
	expect(todayIn("Asia/Kolkata", new Date("2026-11-02T18:31:00.000Z"))).toBe(
		"2026-11-03",
	);
});

test("the last instant before a zone's midnight is still the earlier day", () => {
	expect(todayIn("Asia/Kolkata", new Date("2026-11-02T18:29:59.999Z"))).toBe(
		"2026-11-02",
	);
});

test("a zone behind UTC is still on the previous day", () => {
	expect(todayIn("America/New_York", new Date("2026-11-02T03:00:00.000Z"))).toBe(
		"2026-11-01",
	);
});

// 1 November 2026 is Los Angeles's daylight-saving end: 01:00 to 02:00 happens twice, so the
// day has 25 hours, and its midnight moves from 07:00 to 08:00 UTC.
describe("todayIn across Los Angeles's daylight-saving end", () => {
	const LA = "America/Los_Angeles";

	test.each([
		["2026-11-01T07:00:00.000Z", "2026-11-01", "midnight, in PDT"],
		["2026-11-01T08:30:00.000Z", "2026-11-01", "the first 01:30, in PDT"],
		["2026-11-01T09:30:00.000Z", "2026-11-01", "the second 01:30, in PST"],
		[
			"2026-11-02T07:59:59.999Z",
			"2026-11-01",
			"23:59 in PST, an hour later in UTC",
		],
		["2026-11-02T08:00:00.000Z", "2026-11-02", "the next midnight, in PST"],
	])("%s is %s: %s", (instant, expected) => {
		expect(todayIn(LA, new Date(instant))).toBe(expected);
	});

	test("the day before keeps its PDT midnight", () => {
		expect(todayIn(LA, new Date("2026-11-01T06:59:59.999Z"))).toBe("2026-10-31");
	});
});

test("utcDate is the date in UTC", () => {
	expect(utcDate(new Date("2026-11-02T23:59:59.999Z"))).toBe("2026-11-02");
	expect(utcDate(new Date("2026-11-03T00:00:00.000Z"))).toBe("2026-11-03");
});

describe("isIsoDate", () => {
	test.each([
		"2026-11-02",
		"2026-01-01",
		"2026-12-31",
		"2028-02-29",
		"2000-02-29",
		"0001-01-01",
		"9999-12-31",
	])("accepts %j", (text) => {
		expect(isIsoDate(text)).toBe(true);
	});

	test.each([
		["2026-02-29", "29 February outside a leap year"],
		["1900-02-29", "1900 was not a leap year"],
		["2026-02-30", "a day past the month's end"],
		["2026-04-31", "31 April"],
		["2026-13-01", "month 13"],
		["2026-00-10", "month 0"],
		["2026-01-00", "day 0"],
		// D-490: Postgres has no year 0 and refuses it with 22008, which would be a 500.
		["0000-01-01", "the year 0000"],
		["0000-12-31", "the last day of the year 0000"],
		["2026-1-01", "a one-digit month"],
		["26-01-01", "a two-digit year"],
		["20261101", "no dashes"],
		[" 2026-11-02", "a leading space"],
		["2026-11-02T00:00", "a time"],
		["2026/11/02", "slashes"],
		["", "empty"],
	])("refuses %j: %s", (text) => {
		expect(isIsoDate(text)).toBe(false);
	});
});

describe("shiftDays", () => {
	test.each([
		["2026-11-02", -364, "2025-11-03"],
		["2026-11-02", 0, "2026-11-02"],
		["2026-11-02", 1, "2026-11-03"],
		["2026-03-01", -1, "2026-02-28"],
		["2028-03-01", -1, "2028-02-29"],
		["2026-12-31", 1, "2027-01-01"],
		// A daylight-saving change in the machine's zone never shifts a calendar date.
		["2026-03-29", 1, "2026-03-30"],
		["2026-11-01", 1, "2026-11-02"],
	])("%s moved %i days is %s", (date, days, expected) => {
		expect(shiftDays(date, days)).toBe(expected);
	});
});

describe("daysInRange", () => {
	test.each([
		["2026-10-05", "2026-10-20", 16],
		["2026-10-05", "2026-10-05", 1],
		["2026-10-01", "2026-10-31", 31],
		["2026-02-01", "2026-02-28", 28],
		["2028-02-01", "2028-02-29", 29],
		["2025-12-31", "2026-01-01", 2],
		["2026-01-01", "2026-12-31", 365],
		// Daylight-saving changes never touch a calendar-date count.
		["2026-03-28", "2026-03-30", 3],
		["2026-10-24", "2026-10-26", 3],
	])("from %s to %s counts %i days, both ends included", (from, to, days) => {
		expect(daysInRange(from, to)).toBe(days);
	});
});

describe("monthsBefore (BR-F03-62)", () => {
	test.each([
		// golden: section 5's payee history windows on 2 November.
		["2026-11-02", 3, "2026-08-02"],
		["2026-11-02", 1, "2026-10-02"],
		["2026-11-02", 12, "2025-11-02"],
		// A day the earlier month lacks clamps to its last day.
		["2026-05-31", 3, "2026-02-28"],
		["2028-05-31", 3, "2028-02-29"],
		["2026-03-31", 1, "2026-02-28"],
		["2026-01-15", 1, "2025-12-15"],
	])("%s minus %i months is %s", (date, months, expected) => {
		expect(monthsBefore(date, months)).toBe(expected);
	});
});

// BR-F05-01: months keep the anchor day and clamp it to each month's length.
describe("shiftMonths (BR-F05-01)", () => {
	test.each([
		["2026-01-31", 0, "2026-01-31"],
		["2026-01-31", 1, "2026-02-28"],
		["2026-01-31", 2, "2026-03-31"],
		["2026-01-31", 3, "2026-04-30"],
		["2026-08-31", 5, "2027-01-31"],
		["2026-11-30", 3, "2027-02-28"],
		["2026-11-30", 6, "2027-05-30"],
		["2028-02-29", 12, "2029-02-28"],
		["2028-02-29", 48, "2032-02-29"],
		["2026-10-12", 12, "2027-10-12"],
		["2026-05-31", -3, "2026-02-28"],
		["2026-03-15", -15, "2024-12-15"],
		["2026-12-31", 2, "2027-02-28"],
	])("%s plus %i months is %s", (date, months, expected) => {
		expect(shiftMonths(date, months)).toBe(expected);
	});

	test("a leap day plus one month in a leap year is 29 Feb to 29 Mar", () => {
		expect(shiftMonths("2028-01-29", 1)).toBe("2028-02-29");
		expect(shiftMonths("2027-01-29", 1)).toBe("2027-02-28");
	});

	test("never reads the machine's zone: the same on the day a zone changes its clocks", () => {
		expect(shiftMonths("2026-10-31", 1)).toBe("2026-11-30");
		expect(shiftMonths("2026-03-29", 1)).toBe("2026-04-29");
	});
});

describe("weekdayIndex", () => {
	// 1 November 2026 is a Sunday.
	test.each([
		["2026-11-01", 0],
		["2026-11-02", 1],
		["2026-11-05", 4],
		["2026-11-07", 6],
		["2026-12-01", 2],
		["2028-02-29", 2],
		["2000-01-01", 6],
		["2027-01-01", 5],
	])("%s is weekday %i", (date, expected) => {
		expect(weekdayIndex(date)).toBe(expected);
	});

	test.each(["Pacific/Kiritimati", "Pacific/Pago_Pago", "America/New_York"])(
		"never moves to the day before or after in a device zone such as %s",
		(zone) => {
			vi.stubEnv("TZ", zone);
			expect(weekdayIndex("2026-11-01")).toBe(0);
			expect(weekdayIndex("2026-03-08")).toBe(0);
			expect(weekdayIndex("2026-11-05")).toBe(4);
		},
	);
});

describe("msUntilMidnight (BR-F05-33)", () => {
	test("at the next midnight in the profile's zone", () => {
		// 8:00 UTC is 13:30 in Kolkata, so 10.5 hours remain.
		expect(
			msUntilMidnight(new Date("2026-11-02T08:00:00Z"), "Asia/Kolkata"),
		).toBe(10.5 * 3_600_000);
	});

	test("the zone decides which day it is", () => {
		// 20:00 UTC on 2 November is already 3 November, 01:30, in Kolkata.
		expect(
			msUntilMidnight(new Date("2026-11-02T20:00:00Z"), "Asia/Kolkata"),
		).toBe(22.5 * 3_600_000);
		expect(msUntilMidnight(new Date("2026-11-02T20:00:00Z"), "UTC")).toBe(
			4 * 3_600_000,
		);
	});

	test("one second before midnight leaves one second", () => {
		expect(
			msUntilMidnight(new Date("2026-11-02T18:29:59Z"), "Asia/Kolkata"),
		).toBe(1000);
	});

	test("exactly at midnight a whole day remains", () => {
		expect(
			msUntilMidnight(new Date("2026-11-02T18:30:00Z"), "Asia/Kolkata"),
		).toBe(24 * 3_600_000);
	});

	test("a day with a clock change is 23 or 25 hours long", () => {
		// New York leaves summer time at 2:00 on 1 November 2026.
		expect(
			msUntilMidnight(new Date("2026-11-01T04:00:00Z"), "America/New_York"),
		).toBe(25 * 3_600_000);
	});

	test("a day that loses an hour is 23 hours long", () => {
		// New York enters summer time at 2:00 on 8 March 2026.
		expect(
			msUntilMidnight(new Date("2026-03-08T05:00:00Z"), "America/New_York"),
		).toBe(23 * 3_600_000);
	});

	test("the last day of the year leads to 1 January", () => {
		expect(msUntilMidnight(new Date("2026-12-31T23:00:00Z"), "UTC")).toBe(
			3_600_000,
		);
	});
});

describe("daysAfter", () => {
	test.each([
		["the day itself", "2026-11-02", 0],
		["the next day", "2026-11-03", 1],
		["the day before", "2026-11-01", -1],
		["a year on", "2027-11-02", 365],
		["across a leap day", "2028-11-02", 731],
		["years before", "2023-11-02", -1096],
	])("counts to %s", (_, date, days) => {
		expect(daysAfter("2026-11-02")(date)).toBe(days);
	});

	test("one counter answers many dates, and agrees with daysInRange", () => {
		const count = daysAfter("2026-01-31");
		for (const date of ["2026-02-28", "2026-03-29", "2026-10-25", "2026-02-01"])
			expect(count(date)).toBe(daysInRange("2026-01-31", date) - 1);
	});
});
