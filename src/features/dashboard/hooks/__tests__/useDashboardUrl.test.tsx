import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useDashboardUrl } from "../useDashboardUrl";
import { urlHarness } from "@/hooks/__tests__/helpers";

afterEach(() => vi.restoreAllMocks());

const CURRENT = "2026-11";

async function renderUrl(
	search: string,
	options?: { lag?: boolean; late?: boolean },
) {
	const { calls, Url, flush } = urlHarness(search, "/dashboard", options);
	const view = renderHook(() => useDashboardUrl(CURRENT), { wrapper: Url });
	await act(async () => {});
	return { ...view, calls, flush };
}

describe("reading the URL (BR-F08-01)", () => {
	test("no month is the current month, with no notice and no history call", async () => {
		const { result, calls } = await renderUrl("");
		expect(result.current.month).toBe(CURRENT);
		expect(result.current.notice).toBe(false);
		expect(calls).toEqual([]);
	});

	test("an empty month counts as absent, with no notice (D-458)", async () => {
		const { result, calls } = await renderUrl("?month=");
		expect(result.current.month).toBe(CURRENT);
		expect(result.current.notice).toBe(false);
		expect(calls).toEqual([]);
	});

	test.each(["2026-10", "2026-09", "2000-01"])(
		"?month=%s shows that month",
		async (month) => {
			const { result, calls } = await renderUrl(`?month=${month}`);
			expect(result.current.month).toBe(month);
			expect(result.current.notice).toBe(false);
			expect(calls).toEqual([]);
		},
	);

	// D-645
	test("a month before the first Transaction shows, with no notice", async () => {
		const { result, calls } = await renderUrl("?month=2026-08");
		expect(result.current.month).toBe("2026-08");
		expect(result.current.notice).toBe(false);
		expect(calls).toEqual([]);
	});

	test("a link naming the current month is kept as it is", async () => {
		const { result, calls } = await renderUrl("?month=2026-11");
		expect(result.current.month).toBe(CURRENT);
		expect(result.current.notice).toBe(false);
		expect(calls).toEqual([]);
	});
});

describe("an invalid month (FIL-5, AC-F08-24)", () => {
	test.each([
		"?month=2026-12",
		"?month=1999-12",
		"?month=2026-13",
		"?month=oct",
		"?month=2026-10&month=2026-09",
		"?month=&month=2026-10",
	])("%s is dropped with the notice, by replacing the URL", async (search) => {
		const { result, calls } = await renderUrl(search);
		expect(result.current.month).toBe(CURRENT);
		expect(result.current.notice).toBe(true);
		expect(calls).toEqual([{ mode: "replace", href: "/dashboard" }]);
	});

	test("the notice stays once the URL is clean, until dismissed", async () => {
		const { result } = await renderUrl("?month=2030-01");
		expect(result.current.notice).toBe(true);
		act(() => result.current.dismissNotice());
		expect(result.current.notice).toBe(false);
	});

	test("changing the month drops the notice", async () => {
		const { result } = await renderUrl("?month=2030-01");
		act(() => result.current.setMonth("2026-10"));
		expect(result.current.notice).toBe(false);
	});

	test("the cleanup waits for Next's router, which listens only after its own effect", async () => {
		const { calls } = await renderUrl("?month=bad", { late: true });
		expect(calls).toEqual([{ mode: "replace", href: "/dashboard" }]);
	});
});

describe("changing the month (AC-F08-24)", () => {
	test("pushes a history entry naming the month", async () => {
		const { result, calls } = await renderUrl("");
		act(() => result.current.setMonth("2026-10"));
		expect(calls).toEqual([{ mode: "push", href: "/dashboard?month=2026-10" }]);
		expect(result.current.month).toBe("2026-10");
	});

	test("the current month is written as the page with no month", async () => {
		const { result, calls } = await renderUrl("?month=2026-10");
		act(() => result.current.setMonth(CURRENT));
		expect(calls).toEqual([{ mode: "push", href: "/dashboard" }]);
		expect(result.current.month).toBe(CURRENT);
	});

	test("choosing the month already shown adds no history entry", async () => {
		const shown = await renderUrl("?month=2026-10");
		act(() => shown.result.current.setMonth("2026-10"));
		expect(shown.calls).toEqual([]);
		const current = await renderUrl("");
		act(() => current.result.current.setMonth(CURRENT));
		expect(current.calls).toEqual([]);
	});

	test("each change is its own entry, so Back goes through them", async () => {
		const { result, calls } = await renderUrl("");
		act(() => result.current.setMonth("2026-10"));
		act(() => result.current.setMonth("2026-09"));
		expect(calls.map((call) => call.mode)).toEqual(["push", "push"]);
		expect(result.current.month).toBe("2026-09");
	});

	test("Back to an earlier link shows its month", async () => {
		const { result, calls, flush } = await renderUrl("", { lag: true });
		act(() => result.current.setMonth("2026-10"));
		act(() => flush());
		expect(result.current.month).toBe("2026-10");
		expect(calls).toHaveLength(1);
	});
});
