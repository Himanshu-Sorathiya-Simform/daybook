import { describe, expect, test } from "vitest";

import { monthlyCostLine, renewalRows } from "../upcoming";
import { dashboardAnswer } from "./fixtures";

const IN = {
	today: "2026-11-02",
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
} as const;

describe("Coming up's renewals (BR-F08-14, AC-F08-34)", () => {
	const rows = renewalRows(dashboardAnswer().subscriptions.upcoming, IN);

	test("golden lists Netflix, Cult Gym, Sunrise Apartments and Amazon Prime in the answer's order", () => {
		expect(rows.map((row) => row.name)).toEqual([
			"Netflix",
			"Cult Gym",
			"Sunrise Apartments",
			"Amazon Prime",
		]);
	});

	test("each date has the year only when it is not the current one", () => {
		expect(rows.map((row) => row.date)).toEqual([
			"5 Nov",
			"10 Nov",
			"1 Dec",
			"12 Oct 2027",
		]);
	});

	test("each keeps its amount, in minor units, for Money to write", () => {
		expect(rows.map((row) => row.amountMinor)).toEqual([
			64900, 150000, 1800000, 149900,
		]);
	});

	test("each is keyed by its Subscription", () => {
		expect(new Set(rows.map((row) => row.id)).size).toBe(4);
		expect(rows[0]?.id).toMatch(/^0199a000-/);
	});

	test("the current year follows the profile's today, not the clock", () => {
		const next = renewalRows(dashboardAnswer().subscriptions.upcoming, {
			...IN,
			today: "2027-01-05",
		});
		expect(next.map((row) => row.date)).toEqual([
			"5 Nov 2026",
			"10 Nov 2026",
			"1 Dec 2026",
			"12 Oct",
		]);
	});

	test("no renewals give no rows", () => {
		expect(renewalRows([], IN)).toEqual([]);
	});

	test("dates follow the profile's locale", () => {
		const [first] = renewalRows(dashboardAnswer().subscriptions.upcoming, {
			...IN,
			dateLocale: "en-US",
		});
		expect(first?.date).toBe("Nov 5");
	});
});

describe("the monthly cost line (BR-F08-14, AC-F08-34)", () => {
	test("golden reads ₹20,273.92 a month across 4 Subscriptions", () => {
		expect(monthlyCostLine(dashboardAnswer().subscriptions, IN)).toBe(
			"₹20,273.92 a month across 4 Subscriptions",
		);
	});

	test("one Subscription is singular", () => {
		expect(monthlyCostLine({ monthlyMinor: 64900, count: 1 }, IN)).toBe(
			"₹649.00 a month across 1 Subscription",
		);
	});

	test("amounts follow the profile's currency", () => {
		expect(
			monthlyCostLine(
				{ monthlyMinor: 2027392, count: 4 },
				{ currency: "USD", numberLocale: "en-US" },
			),
		).toBe("$20,273.92 a month across 4 Subscriptions");
	});
});
