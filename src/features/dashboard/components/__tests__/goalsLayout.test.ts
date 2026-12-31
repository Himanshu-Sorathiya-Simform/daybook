import { expect, test } from "vitest";

import { GOAL_LIST, GOAL_ROW, GOAL_LINES, GOAL_HEAD } from "../goalsLayout";

// The widget and its skeleton share these, so nothing moves when the figures arrive (section 6).
test.each([
	["the Goals stand one above the next", GOAL_LIST, "flex flex-col gap-1"],
	[
		"the icon is beside the lines, and the row reaches past the text on both sides",
		GOAL_ROW,
		"flex gap-3 -mx-2 px-2",
	],
	[
		"the lines take the room left and can be cut short",
		GOAL_LINES,
		"flex flex-1 flex-col min-w-0",
	],
	[
		"the name and the percent share a line",
		GOAL_HEAD,
		"flex items-baseline gap-2.5",
	],
])("%s", (_name, classes, expected) => {
	expect(classes.split(" ")).toEqual(expect.arrayContaining(expected.split(" ")));
});
