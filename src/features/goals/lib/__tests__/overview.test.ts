import { expect, test } from "vitest";

import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { goalTransactionsHref } from "../deep-link";
import { overviewRows } from "../overview";

const { summary } = GOLDEN_GOAL_LIST;
const rows = (items: GoalItem[], keptMonthlyMinor: number | null = 6139150) =>
	overviewRows(
		{ items, summary: { ...summary, keptMonthlyMinor } },
		GOLDEN_FORMATS,
	);

test("golden: what the dates need, what goes in and what is kept (BR-F06-23)", () => {
	expect(overviewRows(GOLDEN_GOAL_LIST, GOLDEN_FORMATS)).toEqual([
		{ label: "To make every date", amount: "₹6,250.00", note: "Vacation" },
		{
			label: "You've been adding",
			amount: "₹7,500.00",
			note: "Average of the last 3 full months, or fewer for newer Goals",
		},
		{
			label: "You keep",
			amount: "₹61,391.50",
			note: "Income minus spending, before Goals, on average",
		},
	]);
});

test("every dated Goal is added and named, in the page's order", () => {
	const car = goalItem("vacation", { record: { name: "Car" } });
	expect(rows([goalItem("vacation"), car])[0]).toMatchObject({
		amount: "₹12,500.00",
		note: "Vacation, Car",
	});
});

test("a locked, due, passed, reached or ended Goal needs nothing each month", () => {
	const none = [
		goalItem("vacation", { item: { locked: true } }),
		goalItem("vacation", { record: { targetDate: "2026-11-30" } }),
		goalItem("vacation", { record: { targetDate: "2026-11-01" } }),
		goalItem("vacation", { money: { progressMinor: 3000000 } }),
		goalItem("vacation", { record: { state: "archived" } }),
		goalItem("emergencyFund"),
	];
	expect(rows(none)[0]).toMatchObject({
		amount: "₹0.00",
		note: "No Goal has a date ahead",
	});
});

test("a pace below zero takes nothing from the others, and a locked one counts", () => {
	const out = goalItem("vacation", {
		money: { recentMonthsMinor: [-900000, 0, 0] },
	});
	const locked = goalItem("emergencyFund", { item: { locked: true } });
	expect(rows([out, locked])[1]?.amount).toBe("₹5,000.00");
	expect(rows([out])[1]?.amount).toBe("₹0.00");
});

test("a Goal with no pace, ended or too new, adds nothing", () => {
	const ended = goalItem("vacation", { record: { state: "archived" } });
	const early = goalItem("vacation", {
		record: { createdAt: "2026-11-01T06:00:00.000Z" },
	});
	expect(rows([ended, early])[1]?.amount).toBe("₹0.00");
});

test("what is kept is left out before a full month, and may be negative or zero", () => {
	expect(rows([], null)).toHaveLength(2);
	expect(rows([], 0)[2]?.amount).toBe("₹0.00");
	expect(rows([], -100050)[2]?.amount).toBe("−₹1,000.50");
});

test("the link to a Goal's Transactions can never add a parameter", () => {
	expect(goalTransactionsHref("abc")).toBe("/transactions?goal=abc");
	expect(goalTransactionsHref("a&type=x")).toBe("/transactions?goal=a%26type%3Dx");
});
