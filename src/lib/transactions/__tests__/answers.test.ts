import { expect, test } from "vitest";

import { BREAKDOWNS } from "../answers";

test("a summary breaks Out down by category and by payee (BR-F03-58)", () => {
	expect(BREAKDOWNS).toEqual(["category", "payee"]);
});
