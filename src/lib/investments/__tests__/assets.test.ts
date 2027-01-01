import { expect, test } from "vitest";

import { ASSET_TYPES, QUANTITY_SCALES } from "../assets";

// BR-F07-12
test("the types run in the page's order: stocks, ETFs, mutual funds, crypto", () => {
	expect(ASSET_TYPES).toEqual(["stock", "etf", "mutual_fund", "crypto"]);
});

// F07 section 3
test("stocks and ETFs are held whole, funds to 3 places and crypto to 8", () => {
	expect(QUANTITY_SCALES).toEqual({
		stock: 0,
		etf: 0,
		mutual_fund: 3,
		crypto: 8,
	});
});
