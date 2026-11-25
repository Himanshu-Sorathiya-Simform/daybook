import { describe, expect, test } from "vitest";

import { PAGE_TEXT } from "../messages";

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
		});
	});

	test("the Add action is the shell's own word, so one action has one name", () => {
		expect(PAGE_TEXT.addTransaction).toBe("Add Transaction");
	});
});
