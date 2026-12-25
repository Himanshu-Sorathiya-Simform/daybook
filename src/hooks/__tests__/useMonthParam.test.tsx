import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { type MonthParamRules, useMonthParam } from "../useMonthParam";
import { urlHarness } from "./helpers";

afterEach(() => vi.restoreAllMocks());

const CURRENT = "2026-11";

// A rule unlike Budgets' and the Dashboard's: only 2026 months are valid, so the hook's own
// behavior shows apart from either page's range.
const RULES: MonthParamRules = {
	read: (params, current) => {
		const values = params.getAll("month");
		if (values.length === 0) return { month: current, invalid: false };
		const [value] = values;
		if (values.length === 1 && value?.startsWith("2026-")) {
			return { month: value, invalid: false };
		}
		return { month: current, invalid: true };
	},
	href: (month, current) =>
		month === current ? "/probe" : `/probe?month=${month}`,
};

async function renderUrl(
	search: string,
	options?: { lag?: boolean; late?: boolean },
) {
	const { calls, Url, flush } = urlHarness(search, "/probe", options);
	const view = renderHook(() => useMonthParam(CURRENT, RULES), { wrapper: Url });
	await act(async () => {});
	return { ...view, calls, flush };
}

describe("reading (the page's rule decides)", () => {
	test("no month is the current month, with no notice and no history call", async () => {
		const { result, calls } = await renderUrl("");
		expect(result.current).toMatchObject({ month: CURRENT, notice: false });
		expect(calls).toEqual([]);
	});

	test("a month the rule accepts is shown as it is", async () => {
		const { result, calls } = await renderUrl("?month=2026-03");
		expect(result.current.month).toBe("2026-03");
		expect(calls).toEqual([]);
	});

	test("a month the rule refuses is the current one, with the notice", async () => {
		const { result } = await renderUrl("?month=2025-12");
		expect(result.current.month).toBe(CURRENT);
		expect(result.current.notice).toBe(true);
	});

	test("the rule is told the current month and the whole query", async () => {
		const read = vi.fn(RULES.read);
		const { Url } = urlHarness("?month=2026-03&other=1", "/probe");
		renderHook(() => useMonthParam(CURRENT, { ...RULES, read }), {
			wrapper: Url,
		});
		const [params, current] = read.mock.calls[0] ?? [];
		expect(current).toBe(CURRENT);
		expect(params?.get("other")).toBe("1");
	});
});

describe("an invalid month (FIL-5)", () => {
	test("replaces the URL with the page's own path, never pushing", async () => {
		const { calls } = await renderUrl("?month=bogus");
		expect(calls).toEqual([{ mode: "replace", href: "/probe" }]);
	});

	test("waits for Next's router, which listens only after its own effect", async () => {
		const { calls } = await renderUrl("?month=bogus", { late: true });
		expect(calls).toEqual([{ mode: "replace", href: "/probe" }]);
	});

	test("an unmount before the router listens cancels the cleanup", async () => {
		const { calls, Url } = urlHarness("?month=bogus", "/probe");
		const { unmount } = renderHook(() => useMonthParam(CURRENT, RULES), {
			wrapper: Url,
		});
		unmount();
		await Promise.resolve();
		expect(calls).toEqual([]);
	});

	test("the notice outlives the cleaned URL until dismissed", async () => {
		const { result } = await renderUrl("?month=bogus");
		expect(result.current.notice).toBe(true);
		act(() => result.current.dismissNotice());
		expect(result.current.notice).toBe(false);
	});

	test("changing the month drops the notice, even to the month shown", async () => {
		const first = await renderUrl("?month=bogus");
		act(() => first.result.current.setMonth("2026-03"));
		expect(first.result.current.notice).toBe(false);
		const second = await renderUrl("?month=bogus");
		act(() => second.result.current.setMonth(CURRENT));
		expect(second.result.current.notice).toBe(false);
	});
});

describe("writing", () => {
	test("pushes the page's link for the month", async () => {
		const { result, calls } = await renderUrl("");
		act(() => result.current.setMonth("2026-03"));
		expect(calls).toEqual([{ mode: "push", href: "/probe?month=2026-03" }]);
		expect(result.current.month).toBe("2026-03");
	});

	test("the current month is the page's link with no month", async () => {
		const { result, calls } = await renderUrl("?month=2026-03");
		act(() => result.current.setMonth(CURRENT));
		expect(calls).toEqual([{ mode: "push", href: "/probe" }]);
	});

	test("the month already shown adds no history entry, so Back never repeats a month", async () => {
		const { result, calls } = await renderUrl("?month=2026-03");
		act(() => result.current.setMonth("2026-03"));
		expect(calls).toEqual([]);
		const current = await renderUrl("");
		act(() => current.result.current.setMonth(CURRENT));
		expect(current.calls).toEqual([]);
	});

	test("each change is its own entry", async () => {
		const { result, calls } = await renderUrl("");
		act(() => result.current.setMonth("2026-03"));
		act(() => result.current.setMonth("2026-02"));
		expect(calls.map((call) => call.mode)).toEqual(["push", "push"]);
		expect(result.current.month).toBe("2026-02");
	});

	test("the router's lag does not make a month repeat or lose an entry", async () => {
		const { result, calls, flush } = await renderUrl("", { lag: true });
		act(() => result.current.setMonth("2026-03"));
		expect(calls).toEqual([{ mode: "push", href: "/probe?month=2026-03" }]);
		act(() => flush());
		expect(result.current.month).toBe("2026-03");
	});
});
