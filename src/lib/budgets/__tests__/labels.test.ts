import { describe, expect, test } from "vitest";

import {
	type Formats,
	headline,
	moneyOf,
	percentOf,
	rowFigures,
	spentOfLimit,
	STATE_TONES,
} from "../labels";

const IN: Formats = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
};

// The Budgets page and the Dashboard's Budgets widget write a row the same way (BR-F04-16,
// BR-F08-09), so these words live here and the feature's own tests cover them in place too.
describe("the row words Budgets and the Dashboard share (BR-F04-16)", () => {
	test("an amount is in the profile's currency and format", () => {
		expect(moneyOf(622000, IN)).toBe("₹6,220.00");
		expect(moneyOf(-1, IN)).toBe("−₹0.01");
	});

	test("tenths of a percent read with one decimal", () => {
		expect(percentOf(1244, IN)).toBe("124.4%");
		expect(percentOf(0, IN)).toBe("0.0%");
	});

	test("the headline is Over by past the limit, else what is left", () => {
		expect(headline(-122000, IN)).toBe("Over by ₹1,220.00");
		expect(headline(95000, IN)).toBe("₹950.00 left");
		expect(headline(0, IN)).toBe("₹0.00 left");
	});

	test("the figures read spent of limit with the percent, then the state in words", () => {
		const food = {
			spentMinor: 622000,
			limitMinor: 500000,
			utilizationTenths: 1244,
		};
		expect(spentOfLimit(food, IN)).toBe("₹6,220.00 of ₹5,000.00 · 124.4%");
		expect(rowFigures(food, IN)).toBe(
			"₹6,220.00 of ₹5,000.00 · 124.4% · Over budget",
		);
		expect(
			rowFigures(
				{ spentMinor: 180000, limitMinor: 200000, utilizationTenths: 900 },
				IN,
			),
		).toBe("₹1,800.00 of ₹2,000.00 · 90.0% · Nearing limit");
	});

	test("each state has a text colour: over in the over colour, at and near in the warning colour", () => {
		expect(STATE_TONES).toEqual({
			over: "text-neg",
			at: "text-warn",
			warning: "text-warn",
			ok: "text-ink",
		});
	});
});
