import { describe, expect, test, vi } from "vitest";

import { firstDayOf } from "@/lib/budgets/months";
import { daysInRange, shiftDays } from "@/lib/time";
import { axisOf, percentAt } from "../axis";

vi.mock("@/lib/budgets/months", { spy: true });

describe("a day's place on an axis", () => {
	const axis = axisOf("2026-11-01", "2026-11-11");

	test.each([
		["its first day", "2026-11-01", 0],
		["the day after", "2026-11-02", 0.1],
		["the middle", "2026-11-06", 0.5],
		["its last day", "2026-11-11", 1],
		["a day before it", "2026-10-31", 0],
		["years before it", "2020-01-01", 0],
		["a day after it", "2026-11-12", 1],
		["years after it", "2056-01-01", 1],
	])("%s", (_, date, place) => {
		expect(axis.place(date)).toBeCloseTo(place, 10);
	});

	test("an axis of one day has everything at its start", () => {
		const day = axisOf("2026-11-01", "2026-11-01");
		expect(day.place("2026-11-01")).toBe(0);
		expect(day.place("2026-10-31")).toBe(0);
		expect(day.place("2026-11-02")).toBe(1);
	});

	test("29 February has a place of its own in a leap year", () => {
		const leap = axisOf("2028-02-28", "2028-03-01");
		expect(leap.place("2028-02-29")).toBe(0.5);
	});
});

test("one axis gives every day of three years, in any order, its own place", () => {
	const axis = axisOf("2027-01-01", "2029-12-31");
	const length = daysInRange(axis.from, axis.end) - 1;
	const days = Array.from({ length: length + 1 }, (_, n) => n);
	const shuffled = days.map((n) => (n * 7) % days.length);
	expect(new Set(shuffled).size).toBe(1096);
	for (const n of shuffled)
		expect(axis.place(shiftDays(axis.from, n))).toBeCloseTo(n / length, 12);
});

// A chart of 1,000 Transactions took 0.7 seconds to draw when every day was counted anew.
test("a month is counted once, however many of its days are placed", () => {
	const axis = axisOf("2026-11-01", "2027-01-31");
	vi.mocked(firstDayOf).mockClear();
	for (let n = 0; n < 92; n++) axis.place(shiftDays("2026-11-01", n));
	expect(firstDayOf).toHaveBeenCalledTimes(3);
});

test("an axis that starts inside a month counts from that day", () => {
	const { place } = axisOf("2026-11-20", "2026-12-20");
	expect(place("2026-11-20")).toBe(0);
	expect(place("2026-11-19")).toBe(0);
	expect(place("2026-12-05")).toBe(0.5);
});

test.each([
	[0, "0%"],
	[1, "100%"],
	[0.5, "50%"],
	[1 / 6, "16.67%"],
	[0.000_04, "0%"],
])("%d is written %s", (share, text) => {
	expect(percentAt(share)).toBe(text);
});
