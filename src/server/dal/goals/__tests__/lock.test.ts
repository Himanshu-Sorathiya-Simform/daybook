// @vitest-environment node
import { expect, test } from "vitest";

import type { ApiError } from "../../../api/errors";
import type { GoalItem } from "@/lib/goals/answers";
import { requireVersion } from "../lock";

/** `requireVersion` (BR-P2-21, D-687). The locks themselves run in lock.integration.test.ts. */

const goal = { id: "vacation", name: "Vacation", version: 3 } as GoalItem;

test("a Goal still at the version the client saw goes through", () => {
	expect(() => requireVersion(goal, 3, "INR")).not.toThrow();
});

test.each([2, 4])(
	"a Goal at version 3 is a conflict for a client at %i, and comes back as it is, with the currency",
	(version) => {
		let error: unknown;
		try {
			requireVersion(goal, version, "INR");
		} catch (caught) {
			error = caught;
		}
		const { code, message, details } = error as ApiError;
		expect({ code, message, details }).toEqual({
			code: "version_conflict",
			message: "This Goal was changed on another device.",
			details: { current: { ...goal, currency: "INR" } },
		});
	},
);
