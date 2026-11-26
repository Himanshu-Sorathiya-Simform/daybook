import { describe, expect, test } from "vitest";

import { defaultWidgets, type WidgetEntry } from "@/lib/dashboard/views";
import { GRID_GAP, placeWidgets } from "../grid";

const entry = (
	id: WidgetEntry["id"],
	size: WidgetEntry["size"],
	hidden = false,
): WidgetEntry => ({ id, size, hidden });

/** A column's start and a span's width, as CSS the way the grid writes them. */
const left = (column: number) =>
	`calc((100% - 100px) / 6 * ${column} + ${column * GRID_GAP}px)`;
const width = (span: number) =>
	`calc((100% - 100px) / 6 * ${span} + ${(span - 1) * GRID_GAP}px)`;

describe("placing Overview at six columns (AC-F08-31, F08 section 3)", () => {
	const { placements, height } = placeWidgets(defaultWidgets(), 6);
	const of = (id: string) => placements.find((placement) => placement.id === id)!;

	test("places every widget, in order", () => {
		expect(placements.map((placement) => placement.id)).toEqual([
			"recent",
			"budgets",
			"categories",
			"incomeExpenses",
			"goals",
			"upcoming",
			"investments",
			"heatmap",
		]);
	});

	test("the first row holds Recent Transactions and Budgets, 580 px tall", () => {
		expect(of("recent")).toMatchObject({
			top: 0,
			height: 580,
			left: "0px",
			width: width(3),
		});
		expect(of("budgets")).toMatchObject({
			top: 0,
			height: 580,
			left: left(3),
			width: width(3),
		});
	});

	test("each row starts below the one before it and a gap", () => {
		expect(of("categories").top).toBe(580 + GRID_GAP);
		expect(of("incomeExpenses").top).toBe(580 + GRID_GAP);
		expect(of("goals").top).toBe(580 + GRID_GAP + 380 + GRID_GAP);
		expect(of("heatmap").top).toBe(
			580 + GRID_GAP + 380 + GRID_GAP + 330 + GRID_GAP,
		);
	});

	test("a row is as tall as its tallest widget", () => {
		expect(of("categories").height).toBe(380);
		// Goals and Coming up are 330, Investments 300: the row is 330.
		for (const id of ["goals", "upcoming", "investments"])
			expect(of(id).height).toBe(330);
	});

	test("the third row has three widgets of a third each, at columns 0, 2 and 4", () => {
		expect(of("goals")).toMatchObject({ left: "0px", width: width(2) });
		expect(of("upcoming")).toMatchObject({ left: left(2), width: width(2) });
		expect(of("investments")).toMatchObject({ left: left(4), width: width(2) });
	});

	test("the heat map is the last widget of its row and stretches to the full width", () => {
		expect(of("heatmap")).toMatchObject({
			left: "0px",
			width: width(6),
			stretched: true,
			size: 3,
		});
		expect(placements.filter((placement) => placement.stretched)).toHaveLength(
			1,
		);
	});

	test("the grid is as tall as its rows and the gaps between them, and no more", () => {
		expect(height).toBe(580 + 380 + 330 + 360 + 3 * GRID_GAP);
	});
});

describe("placing at one column (AC-F08-31)", () => {
	const { placements, height } = placeWidgets(defaultWidgets(), 1);

	test("every widget is the full width on a row of its own, and nothing stretches", () => {
		for (const placement of placements) {
			expect(placement.left).toBe("0px");
			expect(placement.width).toBe("100%");
			expect(placement.stretched).toBe(false);
		}
	});

	test("the widgets stack at their own reserved heights with a gap between", () => {
		const heights = [580, 580, 380, 380, 330, 330, 300, 360];
		expect(placements.map((placement) => placement.height)).toEqual(heights);
		let top = 0;
		for (const [index, placement] of placements.entries()) {
			expect(placement.top).toBe(top);
			top += heights[index]! + GRID_GAP;
		}
		expect(height).toBe(top - GRID_GAP);
	});
});

describe("other arrangements", () => {
	test("no widgets give an empty grid of no height", () => {
		expect(placeWidgets([], 6)).toEqual({ placements: [], height: 0 });
		expect(placeWidgets([], 1)).toEqual({ placements: [], height: 0 });
	});

	test("one widget alone in its row stretches to the full width", () => {
		const { placements, height } = placeWidgets([entry("goals", 2)], 6);
		expect(placements[0]).toMatchObject({
			left: "0px",
			width: width(6),
			stretched: true,
			height: 330,
		});
		expect(height).toBe(330);
	});

	test("a full-width widget is not stretched, since nothing is left of its row", () => {
		const { placements } = placeWidgets([entry("recent", 6)], 6);
		expect(placements[0]).toMatchObject({ width: width(6), stretched: false });
	});

	test("two thirds and a third fill a row with no stretch", () => {
		const { placements } = placeWidgets(
			[entry("budgets", 4), entry("upcoming", 2)],
			6,
		);
		expect(placements.map((placement) => placement.width)).toEqual([
			width(4),
			width(2),
		]);
		expect(placements[1]?.left).toBe(left(4));
		expect(placements.some((placement) => placement.stretched)).toBe(false);
	});

	test("a half that cannot join a two-thirds widget starts the next row", () => {
		const { placements } = placeWidgets(
			[entry("budgets", 4), entry("recent", 3)],
			6,
		);
		expect(placements[1]).toMatchObject({ top: 580 + GRID_GAP, left: "0px" });
		expect(placements[0]?.stretched).toBe(true);
	});

	test("the widget's size is kept beside its stretched width, which is never stored", () => {
		const { placements } = placeWidgets([entry("investments", 2)], 6);
		expect(placements[0]).toMatchObject({ size: 2, stretched: true });
	});
});
