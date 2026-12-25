import { describe, expect, test } from "vitest";

import { loadedMessage, showLabel, transactionCount } from "../labels";

describe("counts", () => {
	test.each([
		[0, "0 Transactions"],
		[1, "1 Transaction"],
		[2, "2 Transactions"],
		[50, "50 Transactions"],
	])("%i reads %s", (count, text) => {
		expect(transactionCount(count)).toBe(text);
	});

	test.each([
		[50, "Loaded 50 more Transactions"],
		[20, "Loaded 20 more Transactions"],
		[1, "Loaded 1 more Transaction"],
	])("a page of %i announces %s", (count, text) => {
		expect(loadedMessage(count)).toBe(text);
	});
});

describe("showLabel (BR-F03-39)", () => {
	test("reads Show Transactions while the count is on its way", () => {
		expect(showLabel(undefined)).toBe("Show Transactions");
	});

	test("reads No matches for a count of none", () => {
		expect(showLabel(0)).toBe("No matches");
	});

	test.each([
		[1, "Show 1 Transaction"],
		[2, "Show 2 Transactions"],
		[137, "Show 137 Transactions"],
	])("a count of %i reads %s", (count, text) => {
		expect(showLabel(count)).toBe(text);
	});
});
