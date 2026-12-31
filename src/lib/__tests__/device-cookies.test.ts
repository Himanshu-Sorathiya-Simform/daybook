import { afterEach, describe, expect, test, vi } from "vitest";

import {
	choiceOf,
	dashboardViewOf,
	DEVICE_COOKIE_MAX_AGE,
	isShortcutsOn,
	isWideValue,
	SHORTCUTS_COOKIE,
	DASHBOARD_VIEW_COOKIE,
	WIDE_COOKIE,
	wideValue,
	writeDeviceCookie,
} from "../device-cookies";

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.cookie = "daybook_test=; Max-Age=0; Path=/";
});

describe("the device cookies (D-629)", () => {
	test("last a year, as the sidebar's does", () => {
		expect(DEVICE_COOKIE_MAX_AGE).toBe(365 * 24 * 60 * 60);
	});

	test("the window class cookie is daybook_wide", () => {
		expect(WIDE_COOKIE).toBe("daybook_wide");
		expect(DASHBOARD_VIEW_COOKIE).toBe("daybook_view_dashboard");
	});

	test.each([
		[true, "wide"],
		[false, "narrow"],
	])("a wide window of %s is written %s", (wide, value) => {
		expect(wideValue(wide)).toBe(value);
	});

	test.each([
		["wide", true],
		["narrow", false],
		[undefined, false],
		["", false],
		["Wide", false],
		["wide ", false],
		["1", false],
	])("%j says the window was wide: %s", (value, expected) => {
		expect(isWideValue(value)).toBe(expected);
	});
});

describe("dashboardViewOf (BR-F08-27)", () => {
	test.each([
		"overview",
		"0192f0c4-7a1e-7c3b-9d2a-000000000001",
		"0192F0C4-7A1E-7C3B-9D2A-000000000001",
	])("%s reaches the page", (value) => {
		expect(dashboardViewOf(value)).toBe(value);
	});

	test.each([
		undefined,
		"",
		"OVERVIEW",
		"overview ",
		"not-a-view",
		"0192f0c4-7a1e-7c3b-9d2a-00000000000",
		"0192f0c4-7a1e-7c3b-9d2a-0000000000011",
		"<script>alert(1)</script>",
		"x".repeat(4000),
	])("%j is none, so the page shows Overview", (value) => {
		expect(dashboardViewOf(value)).toBeNull();
	});
});

describe("choiceOf", () => {
	const VIEWS = ["list", "calendar", "table"] as const;

	test.each(VIEWS)("names %s when it is allowed", (value) => {
		expect(choiceOf(value, VIEWS, "list")).toBe(value);
	});

	test.each([undefined, null, "", "grid", "TABLE", " table", "table "])(
		"%j is the fallback",
		(value) => {
			expect(choiceOf(value, VIEWS, "calendar")).toBe("calendar");
		},
	);

	test("an inherited property name is the fallback, not a choice", () => {
		expect(choiceOf("valueOf", VIEWS, "list")).toBe("list");
		expect(choiceOf("__proto__", VIEWS, "list")).toBe("list");
	});
});

describe("writeDeviceCookie", () => {
	test("keeps a value for a year, on every path, for same-site requests", () => {
		const set = vi.spyOn(document, "cookie", "set");
		writeDeviceCookie("daybook_test", "calendar");
		expect(set).toHaveBeenCalledExactlyOnceWith(
			`daybook_test=calendar; Max-Age=${DEVICE_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`,
		);
	});

	test("is Secure when the page is served over https", () => {
		vi.stubGlobal("location", { ...window.location, protocol: "https:" });
		const set = vi.spyOn(document, "cookie", "set");
		writeDeviceCookie("daybook_test", "wide");
		expect(set.mock.calls[0]![0]).toMatch(/; Secure$/);
	});

	test("is not Secure over http, where the browser would drop it", () => {
		vi.stubGlobal("location", { ...window.location, protocol: "http:" });
		const set = vi.spyOn(document, "cookie", "set");
		writeDeviceCookie("daybook_test", "wide");
		expect(set.mock.calls[0]![0]).not.toMatch(/Secure/);
	});

	test("the browser keeps it for the next read", () => {
		writeDeviceCookie("daybook_test", "table");
		expect(document.cookie).toContain("daybook_test=table");
	});

	test("a later write replaces the value", () => {
		writeDeviceCookie("daybook_test", "table");
		writeDeviceCookie("daybook_test", "list");
		expect(document.cookie).toContain("daybook_test=list");
		expect(document.cookie).not.toContain("daybook_test=table");
	});
});

describe("isShortcutsOn (D-672)", () => {
	test("the cookie is daybook_shortcuts", () => {
		expect(SHORTCUTS_COOKIE).toBe("daybook_shortcuts");
	});

	test("single keys are on unless the device turned them off", () => {
		expect(isShortcutsOn(undefined)).toBe(true);
		expect(isShortcutsOn("on")).toBe(true);
		expect(isShortcutsOn("nonsense")).toBe(true);
		expect(isShortcutsOn("off")).toBe(false);
	});
});
