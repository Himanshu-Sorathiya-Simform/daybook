import { renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { useMonthAnnouncement } from "../useMonthAnnouncement";

const render = (month: string, dateLocale = "en-IN") =>
	renderHook(({ month, dateLocale }) => useMonthAnnouncement(month, dateLocale), {
		initialProps: { month, dateLocale },
	});

describe("useMonthAnnouncement (F08 flow 7.2)", () => {
	test("a page load announces nothing", () => {
		expect(render("2026-11").result.current).toBe("");
	});

	test("a change announces the new month's name", () => {
		const { result, rerender } = render("2026-11");
		rerender({ month: "2026-10", dateLocale: "en-IN" });
		expect(result.current).toBe("October 2026");
	});

	test.each<[string, string[], string]>([
		[
			"each change announces its own month",
			["2026-10", "2025-12"],
			"December 2025",
		],
		[
			"the same month again changes nothing",
			["2026-10", "2026-10"],
			"October 2026",
		],
		[
			"going back to the first month announces it",
			["2026-10", "2026-11"],
			"November 2026",
		],
	])("%s", (_name, months, announced) => {
		const { result, rerender } = render("2026-11");
		for (const month of months) rerender({ month, dateLocale: "en-IN" });
		expect(result.current).toBe(announced);
	});

	test("the month is written in the profile's date locale", () => {
		const { result, rerender } = render("2026-11", "de-DE");
		rerender({ month: "2026-10", dateLocale: "de-DE" });
		expect(result.current).toBe("Oktober 2026");
	});

	test("a new locale alone announces nothing", () => {
		const { result, rerender } = render("2026-11");
		rerender({ month: "2026-11", dateLocale: "de-DE" });
		expect(result.current).toBe("");
	});
});
