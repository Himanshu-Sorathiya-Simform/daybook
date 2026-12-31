import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { goalDeleteSchema } from "@/lib/goals/schemas";
import {
	changedMonths,
	deleteBody,
	deleteEffects,
	deleteLabel,
	earlierMonthsText,
	rowsGoText,
} from "../delete";
import { monthFigure } from "../month-figure";
import { moved } from "./transactions";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");

describe("the months a delete changes (BR-F06-20)", () => {
	test("each once, newest first, with what the Goal added to it", () => {
		expect(
			changedMonths([
				moved(1, "2026-09-20", 300000),
				moved(2, "2026-10-02", -100000),
				moved(3, "2026-10-31", 300000),
				moved(4, "2025-12-31", 50000),
				moved(5, "2026-11-01", -20000),
			]),
		).toEqual([
			{ month: "2026-11", addedMinor: -20000 },
			{ month: "2026-10", addedMinor: 200000 },
			{ month: "2026-09", addedMinor: 300000 },
			{ month: "2025-12", addedMinor: 50000 },
		]);
	});

	test("one whose money came in and left again keeps its figure, so it is left out", () => {
		expect(
			changedMonths([
				moved(1, "2026-10-01", 300000),
				moved(2, "2026-10-02", -300000),
			]),
		).toEqual([]);
		expect(changedMonths([])).toEqual([]);
	});
});

describe("what changes", () => {
	const read = (...given: Parameters<typeof deleteEffects>) =>
		deleteEffects(...given).map(({ label, before, after, isLoading }) =>
			isLoading ? `${label}: loading` : `${label}: ${before} > ${after}`,
		);
	const OCTOBER = { month: "2026-10", addedMinor: 200000 };
	const SEPTEMBER = { month: "2026-09", addedMinor: 300000 };
	const BACK = "Unallocated savings: ₹89,363.00 > ₹94,363.00";

	test("golden Vacation (AC-F06-41)", () => {
		expect(
			read(VACATION, [OCTOBER, SEPTEMBER], [700000, 800000], 8936300, f),
		).toEqual([
			"To Goals in October: ₹7,000.00 > ₹5,000.00",
			"To Goals in September: ₹8,000.00 > ₹5,000.00",
			BACK,
		]);
	});

	test("a month whose money had left goes up, and one in another year has its year", () => {
		expect(
			read(
				VACATION,
				[
					{ month: "2026-10", addedMinor: -100000 },
					{ month: "2025-12", addedMinor: 100000 },
				],
				[-100000, 100000],
				0,
				f,
			),
		).toEqual([
			"To Goals in October: −₹1,000.00 > ₹0.00",
			"To Goals in December 2025: ₹1,000.00 > ₹0.00",
			"Unallocated savings: ₹0.00 > ₹5,000.00",
		]);
	});

	test("each month waits, or is left out, on its own", () => {
		expect(
			read(VACATION, [OCTOBER, SEPTEMBER], ["loading", null], 8936300, f),
		).toEqual(["To Goals in October: loading", BACK]);
		expect(
			read(VACATION, [OCTOBER, SEPTEMBER], [null, 800000], 8936300, f),
		).toEqual(["To Goals in September: ₹8,000.00 > ₹5,000.00", BACK]);
	});

	test("while the Transactions load there is one line, and none once they failed", () => {
		expect(read(VACATION, "loading", [], 8936300, f)).toEqual([
			"To Goals: loading",
			BACK,
		]);
		expect(read(VACATION, null, [], 8936300, f)).toEqual([BACK]);
	});

	test("months past those with a figure are not named", () => {
		expect(
			read(VACATION, [OCTOBER, SEPTEMBER], [700000], 8936300, f),
		).toHaveLength(2);
	});
});

test.each([
	[0, null],
	[3, null],
	[4, "1 earlier month changes too."],
	[5, "2 earlier months change too."],
])("%i months: %s", (count, text) => {
	expect(earlierMonthsText(count)).toBe(text);
});

test("the words for none, one and several Transactions", () => {
	expect(rowsGoText(1)).toBe("Its 1 Transaction is deleted too");
	expect(rowsGoText(3)).toBe("Its 3 Transactions are deleted too");
	expect(deleteLabel("Vacation", 0)).toBe("Delete Vacation");
	expect(deleteLabel("Vacation", 1)).toBe("Delete Goal and 1 Transaction");
	expect(deleteLabel("Vacation", 3)).toBe("Delete Goal and 3 Transactions");
});

test("the request names the number, or nothing for a Goal without any (D-692)", () => {
	expect(deleteBody(3)).toEqual({ withTransactions: true, count: 3 });
	expect(deleteBody(0)).toEqual({});
	for (const count of [0, 1, 3])
		expect(goalDeleteSchema.safeParse(deleteBody(count)).success).toBe(true);
});

test("a month's figure: read, loading, failed or offline (BR-F06-49)", () => {
	const read = (
		data: number | undefined,
		isError = false,
		fetchStatus = "fetching",
	) => monthFigure({ data, isError, fetchStatus }, (value) => value * 2);
	expect(read(4)).toBe(8);
	expect(read(0)).toBe(0);
	// What was read stays when reading it again fails.
	expect(read(4, true, "paused")).toBe(8);
	expect(read(undefined)).toBe("loading");
	expect(read(undefined, true, "idle")).toBeNull();
	expect(read(undefined, false, "paused")).toBeNull();
});
