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

	test("each change announces its own month", () => {
		const { result, rerender } = render("2026-11");
		rerender({ month: "2026-10", dateLocale: "en-IN" });
		rerender({ month: "2025-12", dateLocale: "en-IN" });
		expect(result.current).toBe("December 2025");
	});

	test("the same month again changes nothing", () => {
		const { result, rerender } = render("2026-11");
		rerender({ month: "2026-10", dateLocale: "en-IN" });
		rerender({ month: "2026-10", dateLocale: "en-IN" });
		expect(result.current).toBe("October 2026");
	});

	test("going back to the first month announces it", () => {
		const { result, rerender } = render("2026-11");
		rerender({ month: "2026-10", dateLocale: "en-IN" });
		rerender({ month: "2026-11", dateLocale: "en-IN" });
		expect(result.current).toBe("November 2026");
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
