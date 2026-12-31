import { describe, expect, test } from "vitest";

import {
	PAYEE_MAX,
	payeeCounter,
	PAYEE_WINDOW_DAYS,
	payeeMatches,
	payeeWindowStart,
} from "../payees";

describe("payeeMatches (BR-F03-45, BR-F03-61, D-481)", () => {
	// AC-F03-44
	test.each([
		["Sunrise Apartments", "apart", true, "a later word starts with it"],
		["Indian Oil", "o", true, "the second word starts with it"],
		["Sunrise Apartments", "rise", false, "it sits inside a word"],
		["Sunrise Apartments", "sun", true, "the payee starts with it"],
		[
			"Sunrise Apartments",
			"SUNRISE APART",
			true,
			"it spans words from the start",
		],
		["Swiggy", "SWIG", true, "case does not count"],
		["CAFÉ Ümit", "ümit", true, "letters outside ASCII lower too"],
		["% Club", "%", true, "% is a plain character"],
		["50% Off", "%", false, "% inside a word starts no word"],
		["a_b", "a_", true, "_ is a plain character"],
		["axb", "a_", false, "_ is not a wildcard"],
		["Big  Basket", "basket", true, "any space starts a word"],
		["Big-Basket", "basket", false, "a hyphen does not start a word"],
		["Zeta", "zetas", false, "a longer query never matches"],
		// T1
		["Big Bazaar", "baz", true, "a later word starts with it"],
		["Big Bazaar", "azaar", false, "it sits inside a word"],
		["Big Bazaar", "big b", true, "it spans two words from the start"],
		["", "a", false, "an empty payee matches no text"],
		["Swiggy", "", true, "empty text is the start of every payee"],
		["", "", true, "empty text matches an empty payee too"],
		["Swiggy ", "swiggy ", true, "a trailing space is part of the text"],
		// B9, D-497: Postgres's `lower()`, not JavaScript's, so both sides agree.
		["İstanbul Kebab", "ist", true, "İ lowers to a plain i"],
		["Big İstanbul", "ist", true, "İ lowers to a plain i in a later word"],
		["ΟΔΟΣ", "οδοσ", true, "a capital sigma lowers to σ at the end of a word"],
		["οδος", "οδοσ", false, "the final sigma ς is another letter"],
	])("%j and %j: %s, %s", (payee, q, expected) => {
		expect(payeeMatches(payee, q)).toBe(expected);
	});
});

describe("payeeWindowStart (BR-F03-44, D-481)", () => {
	test("is 364 days before today, so the window holds 365 days", () => {
		expect(PAYEE_WINDOW_DAYS).toBe(365);
		// golden: 2 November 2026 gives a window from 3 November 2025.
		expect(payeeWindowStart("2026-11-02")).toBe("2025-11-03");
	});

	test("counts a leap day as a day", () => {
		expect(payeeWindowStart("2028-03-01")).toBe("2027-03-03");
	});
});

describe("payeeCounter (BR-F03-48)", () => {
	test("shows from 61 characters, and goes on past the limit of 80", () => {
		expect(PAYEE_MAX).toBe(80);
		expect(payeeCounter("")).toBeUndefined();
		expect(payeeCounter("a".repeat(60))).toBeUndefined();
		expect(payeeCounter("a".repeat(61))).toBe("61 / 80");
		expect(payeeCounter("a".repeat(80))).toBe("80 / 80");
		expect(payeeCounter("a".repeat(85))).toBe("85 / 80");
	});

	test("counts code points, as the server does (D-230)", () => {
		expect(payeeCounter("😀".repeat(60))).toBeUndefined();
		expect(payeeCounter(`${"a".repeat(59)}😀😀`)).toBe("61 / 80");
	});
});
