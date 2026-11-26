import { describe, expect, test } from "vitest";

import { dayLabel } from "@/lib/transactions/labels";
import { recentGroups, recentRowHref } from "../recent";
import { goldenRecent } from "./fixtures";

const IN = {
	today: "2026-11-02",
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
} as const;

describe("Recent Transactions' groups (BR-F08-16, AC-F08-32)", () => {
	const groups = recentGroups(goldenRecent(), IN);

	test("golden October's 8 rows are 8 groups, one for each of their days, newest first", () => {
		expect(groups.map((group) => group.key)).toEqual([
			"2026-10-31",
			"2026-10-19",
			"2026-10-18",
			"2026-10-15",
			"2026-10-14",
			"2026-10-12",
			"2026-10-11",
			"2026-10-09",
		]);
		expect(groups.every((group) => group.rows.length === 1)).toBe(true);
	});

	test("each group is labelled the way F03 words a day (BR-F03-31)", () => {
		expect(groups.map((group) => group.label)).toEqual(
			groups.map((group) => dayLabel(group.key, IN)),
		);
		expect(groups[0]?.label).toBe("Sat, 31 Oct");
	});

	test("each group's figures are F03's group totals of the whole day (BR-F03-56)", () => {
		expect(groups.map((group) => group.figures)).toEqual([
			"Out ₹380.00",
			"Out ₹640.00",
			"From Goals +₹1,000.00",
			"To Goals ₹3,000.00",
			"Out ₹2,900.00",
			"Out ₹1,499.00",
			"Out ₹1,800.00",
			"Out −₹1,500.00",
		]);
	});

	test("rows of the same day join one group, in order", () => {
		const recent = goldenRecent();
		const [first, second] = recent.items;
		const sameDay = {
			items: [first!, { ...second!, occurredOn: first!.occurredOn }],
			groups: recent.groups.slice(0, 1),
		};
		const [only, ...rest] = recentGroups(sameDay, IN);
		expect(rest).toEqual([]);
		expect(only?.rows.map((row) => row.id)).toEqual([first!.id, second!.id]);
	});

	test("a row on the day after another day's rows starts a new group, even for a day seen before", () => {
		const recent = goldenRecent();
		const [first, second] = recent.items;
		const out = recentGroups(
			{
				items: [first!, second!, { ...first!, id: "again" }],
				groups: recent.groups,
			},
			IN,
		);
		expect(out.map((group) => group.key)).toEqual([
			"2026-10-31",
			"2026-10-19",
			"2026-10-31",
		]);
	});

	test("a group the answer has no total for has no figures", () => {
		const recent = goldenRecent();
		const out = recentGroups({ items: recent.items, groups: [] }, IN);
		expect(out.every((group) => group.figures === "")).toBe(true);
	});

	test("no rows give no groups", () => {
		expect(recentGroups({ items: [], groups: [] }, IN)).toEqual([]);
	});

	test("today and yesterday are named as in the list", () => {
		const recent = goldenRecent();
		const row = { ...recent.items[0]!, occurredOn: "2026-11-02" };
		const yesterday = { ...recent.items[1]!, occurredOn: "2026-11-01" };
		const out = recentGroups({ items: [row, yesterday], groups: [] }, IN);
		expect(out.map((group) => group.label)).toEqual([
			"Today",
			"Yesterday · Sun, 1 Nov",
		]);
	});
});

describe("a recent row's link (BR-F08-16)", () => {
	test("opens Transactions with the row selected", () => {
		expect(recentRowHref("0199a000-0000-7000-8000-000000000001")).toBe(
			"/transactions?txn=0199a000-0000-7000-8000-000000000001",
		);
	});

	test("encodes an id that needs it", () => {
		expect(recentRowHref("a b&c")).toBe("/transactions?txn=a%20b%26c");
	});
});
