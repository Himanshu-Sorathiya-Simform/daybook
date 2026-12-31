import { describe, expect, test } from "vitest";

import { placeUnder } from "../place";

const BOXES = { amountMinor: "amount", "to.payee": "payee" } as const;

describe("placeUnder", () => {
	test("each message goes under its box, and nothing is left over", () => {
		expect(
			placeUnder({ amountMinor: "Too much.", "to.payee": "Who?" }, BOXES),
		).toEqual({ fields: { amount: "Too much.", payee: "Who?" }, line: null });
	});

	test("the first of the rest is the dialog's own line", () => {
		expect(
			placeUnder(
				{ createdAt: "First.", amountMinor: "A.", id: "Second." },
				BOXES,
			),
		).toEqual({ fields: { amount: "A." }, line: "First." });
	});

	test("nothing in, nothing out", () => {
		expect(placeUnder({}, BOXES)).toEqual({ fields: {}, line: null });
	});
});
