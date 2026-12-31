import { expect, test } from "vitest";

import {
	BUDGETS_COLUMN,
	BUDGET_LIST,
	BUDGET_ROW,
	BUDGET_HEAD,
	BUDGET_TOTAL,
	BUDGET_NOT_BUDGETED,
} from "../budgetsLayout";

// The widget and its skeleton share these, so nothing moves when the figures arrive (section 6).
test.each([
	[
		"the bars, the total and the last line stand one above the next",
		BUDGETS_COLUMN,
		"flex flex-col gap-4.5",
	],
	["the bars stand one above the next", BUDGET_LIST, "flex flex-col gap-4.5"],
	[
		"a bar stacks its lines and reaches past the text on both sides",
		BUDGET_ROW,
		"flex flex-col gap-2 -mx-2 px-2",
	],
	[
		"the category and the headline share a line",
		BUDGET_HEAD,
		"flex items-center gap-2.5",
	],
	["the total sits under a rule", BUDGET_TOTAL, "flex border-t pt-3"],
	[
		"the last line wraps and is pulled up to the total",
		BUDGET_NOT_BUDGETED,
		"flex flex-wrap -mt-1.5",
	],
])("%s", (_name, classes, expected) => {
	expect(classes.split(" ")).toEqual(expect.arrayContaining(expected.split(" ")));
});
