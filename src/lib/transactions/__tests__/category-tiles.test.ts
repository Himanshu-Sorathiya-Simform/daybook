import { describe, expect, test } from "vitest";

import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/categories";
import { categoryTiles } from "../category-tiles";
import { GOLDEN_CATEGORIES } from "./payee-fixtures";

describe("categoryTiles (BR-F03-75, D-550)", () => {
	// AC-F03-62
	test("Expense on golden data: the 6 used, then Utilities, then + 8 more", () => {
		expect(categoryTiles("expense", GOLDEN_CATEGORIES, null, false)).toEqual({
			tiles: [
				"food",
				"entertainment",
				"housing",
				"shopping",
				"transportation",
				"health",
				"utilities",
			],
			rest: 8,
		});
	});

	// AC-F03-62
	test("Income on golden data: all 5, and nothing more", () => {
		expect(categoryTiles("income", GOLDEN_CATEGORIES, null, false)).toEqual({
			tiles: ["salary", "freelance", "investments", "gifts", "other_income"],
			rest: 0,
		});
	});

	test("Refund takes the expense tiles", () => {
		expect(categoryTiles("refund", GOLDEN_CATEGORIES, null, false)).toEqual(
			categoryTiles("expense", GOLDEN_CATEGORIES, null, false),
		);
	});

	test("before the counts load, the first 7 in CAT order", () => {
		expect(categoryTiles("expense", undefined, null, false)).toEqual({
			tiles: EXPENSE_CATEGORIES.slice(0, 7),
			rest: 8,
		});
	});

	test("with more than 7 used, the 7 most used", () => {
		const used = EXPENSE_CATEGORIES.slice()
			.reverse()
			.map((key) => ({ key }));

		expect(categoryTiles("expense", used, null, false).tiles).toEqual(
			EXPENSE_CATEGORIES.slice().reverse().slice(0, 7),
		);
	});

	test("the chosen category joins the tiles when it is not among them", () => {
		expect(categoryTiles("expense", GOLDEN_CATEGORIES, "loans", false)).toEqual({
			tiles: [
				"food",
				"entertainment",
				"housing",
				"shopping",
				"transportation",
				"health",
				"utilities",
				"loans",
			],
			rest: 7,
		});
	});

	test("the chosen category among the tiles adds nothing", () => {
		expect(
			categoryTiles("expense", GOLDEN_CATEGORIES, "food", false).tiles,
		).toHaveLength(7);
	});

	test("a chosen category of another type is not shown", () => {
		expect(categoryTiles("income", GOLDEN_CATEGORIES, "food", false)).toEqual(
			categoryTiles("income", GOLDEN_CATEGORIES, null, false),
		);
	});

	test("expanded, the rest follow in CAT order and no tile shown moves", () => {
		const { tiles, rest } = categoryTiles(
			"expense",
			GOLDEN_CATEGORIES,
			null,
			true,
		);

		expect(tiles).toEqual([
			"food",
			"entertainment",
			"housing",
			"shopping",
			"transportation",
			"health",
			"utilities",
			"education",
			"travel",
			"insurance",
			"personal_care",
			"gifts_donations",
			"fees_taxes",
			"loans",
			"other",
		]);
		expect(rest).toBe(8);
	});

	// D-550: a choice made while the list is open never moves.
	test("expanded, a chosen tile outside the 7 keeps its place in CAT order", () => {
		expect(categoryTiles("expense", GOLDEN_CATEGORIES, "loans", true)).toEqual(
			categoryTiles("expense", GOLDEN_CATEGORIES, null, true),
		);
		expect(
			categoryTiles("expense", GOLDEN_CATEGORIES, "loans", true).tiles.indexOf(
				"loans",
			),
		).toBe(13);
	});

	test("expanded, + N more still counts what the 7 leave out, for Show fewer", () => {
		expect(categoryTiles("expense", GOLDEN_CATEGORIES, "loans", true).rest).toBe(
			8,
		);
	});

	test("income counts never become expense tiles", () => {
		const used = [{ key: "salary" as const }, { key: "food" as const }];

		expect(categoryTiles("expense", used, null, false).tiles[0]).toBe("food");
		expect(categoryTiles("expense", used, null, false).tiles).not.toContain(
			"salary",
		);
	});

	test("every income category shows at once", () => {
		expect(categoryTiles("income", [], null, false).tiles).toEqual(
			INCOME_CATEGORIES,
		);
	});
});
