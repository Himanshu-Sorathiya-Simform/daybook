import { describe, expect, test } from "vitest";

import { LIST_TEXT, PAGE_TEXT, SUBSCRIPTIONS_TEXT } from "../messages";

describe("the page's words (section 6)", () => {
	test("hold the states' texts", () => {
		expect(PAGE_TEXT.title).toBe("Subscriptions");
		expect(PAGE_TEXT.viewLabel).toBe("Show Subscriptions as");
		expect(PAGE_TEXT.loadFailed).toBe("Subscriptions could not be loaded.");
		expect(PAGE_TEXT.loadFailedBody).toBe(
			"Check your connection, then try again. Your Subscriptions are safe.",
		);
		expect(PAGE_TEXT.emptyTitle).toBe("No Subscriptions yet.");
		expect(PAGE_TEXT.emptyBody).toBe(
			"Add rent, streaming, insurance or any bill that repeats.",
		);
		expect(PAGE_TEXT.retry).toBe("Retry");
		expect(PAGE_TEXT.add).toBe("Add a Subscription");
	});
});

describe("LIST_TEXT (BR-F05-22, BR-F05-37)", () => {
	test("holds the list's fixed words", () => {
		expect(LIST_TEXT.label).toBe("Subscriptions");
		expect(LIST_TEXT.newestFirst).toBe("Newest first");
		expect(LIST_TEXT.resume).toBe("Resume");
	});

	test("names a row's menu from the Subscription", () => {
		expect(LIST_TEXT.actionsFor("Netflix")).toBe("Actions for Netflix");
		expect(LIST_TEXT.actionsFor("Cult Gym")).toBe("Actions for Cult Gym");
	});
});

describe("the words for a write that failed (section 8)", () => {
	test("a dialog says the changes are still there, a delete and a notice do not", () => {
		expect(SUBSCRIPTIONS_TEXT).toMatchObject({
			saveFailed:
				"The Subscription could not be saved. Check your connection and try again. Your changes are still here.",
			deleteFailed:
				"The Subscription could not be deleted. Check your connection and try again.",
			noticeFailed:
				"The Subscription could not be saved. Check your connection and try again.",
		});
	});
});

test("the three views and the loading words", () => {
	expect(PAGE_TEXT.viewNames).toEqual({
		list: "List",
		calendar: "Calendar",
		table: "Table",
	});
	expect(PAGE_TEXT.loading).toBe("Loading Subscriptions");
});
