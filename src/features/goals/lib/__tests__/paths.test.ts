import { expect, test } from "vitest";

import * as paths from "../paths";

test("the routes the page writes to are the ones of F06 section 11", () => {
	expect(paths.goalPath("g1")).toBe("/api/goals/g1");
	expect(paths.takeOutPath("g1")).toBe("/api/goals/g1/take-out");
	expect(paths.SHARE_PATH).toBe("/api/goals/share");
	expect(paths.EDITABLE_PATH).toBe("/api/goals/editable");
	expect(paths.TRANSACTIONS_PATH).toBe("/api/transactions");
	expect(paths.UNDO_PATH).toBe("/api/goals/undo");
});
