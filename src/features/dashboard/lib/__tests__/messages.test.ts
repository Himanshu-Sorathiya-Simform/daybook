import { describe, expect, test } from "vitest";

import {
	addChip,
	categoryTableCaption,
	dayBarName,
	editingName,
	FAILURE_TEXT,
	hideButton,
	incomeTableCaption,
	linkedFigure,
	moveEarlier,
	moveLater,
	noBudgetsFor,
	noSpendingIn,
	noTransactionsIn,
	openDayIn,
	PAGE_TEXT,
	sizeButton,
	spentIn,
	toolbarLabel,
	VIEW_TEXT,
	WIDGET_TEXT,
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

// AC-F08-32, AC-F08-33, AC-F08-34
describe("the widgets' own words (F08 section 8)", () => {
	test("each fixed line reads as the spec writes it", () => {
		expect(WIDGET_TEXT).toEqual({
			viewAll: "View all",
			viewAsTable: "View as table",
			viewAsChart: "View as chart",
			subscriptions: "Subscriptions",
			addBudget: "Add a Budget",
			totalBudgeted: "Total budgeted",
			noGoals: "No Goals yet.",
			locked: "Locked",
			noInvestments: "No investments yet.",
			simulated: "Simulated",
			total: "Total",
			category: "Category",
			spent: "Spent",
			share: "Share",
			month: "Month",
			income: "Income",
			spending: "Spending",
			heatmapFeature: "See every day of spending on a calendar heat map.",
			heatmapFrom: "analytics.heatmap.view",
			incomeChartLabel:
				"Income and spending for the last 12 months. View as table for figures.",
		});
	});

	test("the empty lines name the month", () => {
		expect(noBudgetsFor("October 2026")).toBe("No Budgets for October 2026.");
		expect(noSpendingIn("October 2026")).toBe("No spending in October 2026.");
		expect(noTransactionsIn("October 2026")).toBe(
			"No Transactions in October 2026.",
		);
	});

	test("the category table is named for its month", () => {
		expect(categoryTableCaption("October 2026")).toBe(
			"Spending by category, October 2026",
		);
	});
});

describe("what a month that could not be shown says (BR-F08-33, D-656)", () => {
	test("each line reads as the spec writes it", () => {
		expect(FAILURE_TEXT).toEqual({
			failedBody: "Check your connection and try again.",
			offlineTitle: "You're offline.",
			offlineBody:
				"This month isn't saved on this device. It loads when you're back online.",
		});
	});

	test("the income table is named for its 12 months", () => {
		expect(incomeTableCaption).toBe("Income and spending, the last 12 months");
	});
});

describe("the views' and Customize mode's words (BR-F08-25, BR-F08-27, BR-F08-28)", () => {
	test("each fixed line reads as the spec writes it", () => {
		expect(VIEW_TEXT).toEqual({
			viewsLabel: "Dashboard views",
			customize: "Customize",
			newView: "New view",
			cancel: "Cancel",
			hint: "Move with the arrows, size with ⅓ ½ ⅔ Full, hide with ×.",
			leave: "Done keeps your changes. Cancel discards them.",
			rename: "Rename",
			renameTitle: "Rename view",
			delete: "Delete",
			deleteConfirm: "Delete view",
			reset: "Reset to default",
			resetConfirm: "Reset",
			done: "Done",
			toolbar: "Layout",
		});
	});

	test("the ones that name a view or a widget", () => {
		expect(editingName("Budget watch")).toBe("Editing “Budget watch”");
		expect(addChip("Budgets")).toBe("+ Budgets");
		expect(sizeButton("Budgets", "½")).toBe("Budgets size ½");
		expect(moveEarlier("Budgets")).toBe("Move Budgets earlier");
		expect(moveLater("Budgets")).toBe("Move Budgets later");
		expect(hideButton("Budgets")).toBe("Hide Budgets");
		expect(toolbarLabel("Budgets")).toBe("Budgets layout");
	});
});
