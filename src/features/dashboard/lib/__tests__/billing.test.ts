import { describe, expect, test } from "vitest";

import { BILLING_COMPARE, billingHref } from "../billing";

// AC-F08-34
describe("the locked card's links (BR-F08-34, D-652)", () => {
	test("Upgrade opens Billing with the capability that asked", () => {
		expect(billingHref("analytics.heatmap.view")).toBe(
			"/settings/billing?from=analytics.heatmap.view",
		);
	});

	test("encodes what needs it", () => {
		expect(billingHref("a b&c")).toBe("/settings/billing?from=a%20b%26c");
	});

	test("Compare plans opens the plan table on Billing", () => {
		expect(BILLING_COMPARE).toBe("/settings/billing#compare");
	});
});
