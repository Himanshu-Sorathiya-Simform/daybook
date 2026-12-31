import { expect, test } from "vitest";

import {
	SUMMARY_FRAME,
	SAVINGS_COLUMN,
	FIGURES_GRID,
	SPLIT_COLUMN,
} from "../summaryLayout";

// The summary and its skeleton share these, so nothing moves when the figures arrive (section 6).
test.each([
	[
		"two halves side by side, above the widgets",
		SUMMARY_FRAME,
		"relative z-10 grid gap-x-12 gap-y-7",
	],
	["the right half stacks its parts", SAVINGS_COLUMN, "flex flex-col gap-6.5"],
	["the three figures share a row", FIGURES_GRID, "grid gap-5"],
	[
		"where net savings went stacks its lines",
		SPLIT_COLUMN,
		"flex flex-col gap-2.25",
	],
])("%s", (_name, classes, expected) => {
	expect(classes.split(" ")).toEqual(expect.arrayContaining(expected.split(" ")));
});
