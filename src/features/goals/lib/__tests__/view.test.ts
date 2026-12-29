import { describe, expect, test } from "vitest";

import { GOAL_VIEWS, shownView, VIEW_COOKIE, VIEW_KEY } from "../view";

// D-689, D-629: a device already holds these names, so they never change.
test("the names the device remembers the view under", () => {
	expect(VIEW_KEY).toBe("daybook.goals.view");
	expect(VIEW_COOKIE).toBe("daybook_view_goals");
	expect(GOAL_VIEWS).toEqual(["list", "timeline"]);
});

describe("the view that shows (D-689)", () => {
	test.each([
		["list", true, "list"],
		["timeline", true, "timeline"],
		["list", false, "list"],
		["timeline", false, "list"],
	] as const)("%s, wide %s: %s", (view, isWide, shown) => {
		expect(shownView(view, isWide)).toBe(shown);
	});
});
