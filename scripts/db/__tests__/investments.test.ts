// @vitest-environment node
import { expect, test } from "vitest";

import { filledText } from "../investments";

test.each([
	[0, 0, "Nothing to write: every price and portfolio is there."],
	[61_368, 12, "Wrote 61,368 prices and 12 portfolios."],
	[1, 1, "Wrote 1 price and 1 portfolio."],
	[24, 0, "Wrote 24 prices and 0 portfolios."],
	[0, 3, "Wrote 0 prices and 3 portfolios."],
])("%i prices and %i portfolios", (prices, portfolios, text) => {
	expect(filledText({ prices, portfolios })).toBe(text);
});
