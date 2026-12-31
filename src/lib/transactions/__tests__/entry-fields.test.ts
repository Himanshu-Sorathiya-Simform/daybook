import { describe, expect, test } from "vitest";

import { TRANSACTION_MESSAGES } from "../schemas";
import {
	counterOf,
	ENTRY_FIELD_TEXT,
	entryDateLabel,
	noteSchema,
	WINDOW_DAYS,
	windowStart,
} from "../entry-fields";

describe("the entry window (BR-F03-08, TIME-7)", () => {
	test("is today and the 10 days before", () => {
		expect(WINDOW_DAYS).toBe(10);
		expect(windowStart("2026-11-02")).toBe("2026-10-23");
	});

	test("crosses a month and a year", () => {
		expect(windowStart("2026-01-05")).toBe("2025-12-26");
	});
});

describe("entryDateLabel (BR-F03-75)", () => {
	const locale = { today: "2026-11-02", dateLocale: "en-IN" };

	// AC-F03-62
	test("today reads Today, 2 Nov", () => {
		expect(entryDateLabel("2026-11-02", locale)).toBe("Today, 2 Nov");
	});

	test("yesterday reads Yesterday, 1 Nov", () => {
		expect(entryDateLabel("2026-11-01", locale)).toBe("Yesterday, 1 Nov");
	});

	test("an earlier day reads in F02's day format", () => {
		expect(entryDateLabel("2026-10-31", locale)).toBe("Sat, 31 Oct");
	});

	test("a day in another year adds the year", () => {
		expect(
			entryDateLabel("2025-12-31", {
				today: "2026-01-02",
				dateLocale: "en-IN",
			}),
		).toBe("Wed, 31 Dec, 2025");
	});

	test("yesterday across a year reads Yesterday with the day alone", () => {
		expect(
			entryDateLabel("2025-12-31", {
				today: "2026-01-01",
				dateLocale: "en-IN",
			}),
		).toBe("Yesterday, 31 Dec 2025");
	});

	test("follows the profile's date locale", () => {
		expect(
			entryDateLabel("2026-10-31", {
				today: "2026-11-02",
				dateLocale: "de-DE",
			}),
		).toBe("Sa., 31. Okt.");
		expect(
			entryDateLabel("2026-11-02", {
				today: "2026-11-02",
				dateLocale: "de-DE",
			}),
		).toBe("Today, 2. Nov.");
	});
});

describe("counterOf (BR-F03-48)", () => {
	test("the description's shows from 91 characters", () => {
		expect(counterOf("description", "a".repeat(90))).toBeUndefined();
		expect(counterOf("description", "a".repeat(91))).toBe("91 / 120");
	});

	test("the note's always shows", () => {
		expect(counterOf("note", "")).toBe("0 / 500");
		expect(counterOf("note", "a\nb")).toBe("3 / 500");
	});

	test("counts code points, as the server does (D-230)", () => {
		expect(counterOf("description", `${"a".repeat(89)}😀😀`)).toBe("91 / 120");
		expect(counterOf("note", "😀")).toBe("1 / 500");
	});
});

describe("noteSchema (BR-F03-12)", () => {
	test.each([
		["", null],
		["   \n ", null],
		["  Bonus ", "Bonus"],
		["one\ntwo", "one\ntwo"],
		["a".repeat(500), "a".repeat(500)],
		["😀".repeat(500), "😀".repeat(500)],
	])("%j is saved as %j", (text, saved) => {
		expect(noteSchema.parse(text)).toBe(saved);
	});

	test("over 500 characters is refused", () => {
		expect(noteSchema.safeParse("a".repeat(501)).error?.issues[0]?.message).toBe(
			"Use 500 characters or fewer.",
		);
	});
});

describe("ENTRY_FIELD_TEXT (F03 section 8)", () => {
	test("the date's hint is what a refused date says", () => {
		expect(ENTRY_FIELD_TEXT).toEqual({
			dateHint: TRANSACTION_MESSAGES.dateOutOfWindow.replace(
				"Choose today",
				"Today",
			),
			calendarNote:
				"You can choose today or one of the 10 days before. Arrow keys move, Enter picks.",
			noteHint: "Only shown in the details. Line breaks are fine.",
		});
	});
});
