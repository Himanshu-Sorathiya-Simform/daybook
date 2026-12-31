import { expect, test } from "vitest";

import { goalTransactionsHref } from "../deep-link";

test("the Transactions of a Goal are the page's filter, with the id made safe for a link", () => {
	expect(goalTransactionsHref("a b&c")).toBe("/transactions?goal=a%20b%26c");
});
