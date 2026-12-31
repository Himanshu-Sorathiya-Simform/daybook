import { describe, expect, test } from "vitest";

import { chargesHref } from "../deep-link";
import { subscriptionItem } from "./fixtures";

const netflix = subscriptionItem("netflix");

describe("chargesHref (BR-F05-23)", () => {
	test("is Transactions filtered to the Subscription's charges", () => {
		expect(chargesHref(netflix.id)).toBe(`/transactions?sub=${netflix.id}`);
	});

	test("encodes the id", () => {
		expect(chargesHref("a b&c")).toBe("/transactions?sub=a%20b%26c");
	});
});
