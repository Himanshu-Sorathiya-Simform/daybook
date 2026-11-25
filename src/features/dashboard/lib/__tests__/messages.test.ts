import { describe, expect, test } from "vitest";

import {
	dayBarName,
	linkedFigure,
	openDayIn,
	PAGE_TEXT,
	spentIn,
} from "../messages";

describe("the page's own words (F08 sections 6 and 8)", () => {
	test("each reads as the spec writes it", () => {
		expect(PAGE_TEXT).toEqual({
			title: "Dashboard",
			gridLabel: "Choose a month",
			gridCaption:
				"Months before your first Transaction and future months can't be chosen.",
			thisMonth: "This month",
			retry: "Retry",
			loading: "Loading the Dashboard",
			welcomeTitle: "Welcome to Daybook",
			welcomeBody: "Add your first Transaction to see your month take shape.",
			addTransaction: "Add Transaction",
			income: "Income",
			netSavings: "Net savings",
			savingsRate: "Savings rate",
			netSavingsWent: "Where net savings went",
			toGoals: "To Goals",
			unallocated: "Unallocated",
			budgetsThisMonth: "Budgets this month",
			belowZero: "Net savings is below zero, so nothing is unallocated yet.",
			stripLabel: "Daily spending",
			previousDay: "Previous day",
			nextDay: "Next day",
			closeDay: "Close",
			stripView: "Strip view",
			daily: "Daily",
			pace: "Pace",
		});
	});

	test("the Add action is the shell's own word, so one action has one name", () => {
		expect(PAGE_TEXT.addTransaction).toBe("Add Transaction");
	});
});

describe("the functions that name things (BR-F08-07, BR-F08-30, BR-F08-31)", () => {
	test("spentIn names the month's label", () => {
		expect(spentIn("November 2026 · to date")).toBe(
			"Spent in November 2026 · to date",
		);
		expect(spentIn("October 2026")).toBe("Spent in October 2026");
	});

	test("a day's bar reads its day and amount, or nothing", () => {
		expect(dayBarName("9 Oct", "−₹1,500.00")).toBe("9 Oct: −₹1,500.00");
		expect(dayBarName("12 Oct", "₹1,499.00")).toBe("12 Oct: ₹1,499.00");
		expect(dayBarName("2 Oct", null)).toBe("2 Oct: nothing");
	});

	test("the popover's link names its day", () => {
		expect(openDayIn("9 Oct")).toBe("Open 9 Oct in Transactions");
	});

	test("a linked figure reads its amount first, then where it goes", () => {
		expect(linkedFigure("₹31,168.00")).toBe(
			"₹31,168.00, open these Transactions",
		);
		expect(linkedFigure("₹31,168.00").startsWith("₹31,168.00")).toBe(true);
	});
});
