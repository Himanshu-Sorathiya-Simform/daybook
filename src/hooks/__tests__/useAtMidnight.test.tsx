import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { useAtMidnight } from "../useAtMidnight";

const HOURS = 3_600_000;
const KOLKATA = "Asia/Kolkata";

beforeEach(() => {
	// 13:30 in Kolkata: midnight is 10.5 hours away, and 16 hours away in UTC.
	vi.useFakeTimers({
		toFake: ["Date", "setTimeout", "clearTimeout"],
		now: new Date("2026-11-02T08:00:00Z"),
	});
});
afterEach(() => {
	vi.useRealTimers();
});

type Props = {
	id: number | null;
	timezone?: string;
	onMidnight?: (id: number) => void;
};
function mount(props: Props) {
	const onMidnight = vi.fn<(id: number) => void>();
	const view = renderHook(
		({ id, timezone = KOLKATA, onMidnight: own = onMidnight }: Props) =>
			useAtMidnight(id, timezone, own),
		{ initialProps: props },
	);
	return { ...view, onMidnight };
}
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("useAtMidnight (BR-F05-33, D-597)", () => {
	test("calls back with the id at midnight, not a millisecond before", () => {
		const { onMidnight } = mount({ id: 4 });
		pass(10.5 * HOURS - 1);
		expect(onMidnight).not.toHaveBeenCalled();
		pass(1);
		expect(onMidnight).toHaveBeenCalledExactlyOnceWith(4);
	});

	test("calls once, not again the next midnight", () => {
		const { onMidnight } = mount({ id: 1 });
		pass(60 * HOURS);
		expect(onMidnight).toHaveBeenCalledTimes(1);
	});

	test("counts in the zone it is given", () => {
		const { onMidnight } = mount({ id: 1, timezone: "UTC" });
		pass(16 * HOURS - 1);
		expect(onMidnight).not.toHaveBeenCalled();
		pass(1);
		expect(onMidnight).toHaveBeenCalledTimes(1);
	});

	test("no id counts nothing", () => {
		const { onMidnight } = mount({ id: null });
		expect(vi.getTimerCount()).toBe(0);
		pass(48 * HOURS);
		expect(onMidnight).not.toHaveBeenCalled();
	});

	test("an id of 0 is an id", () => {
		const { onMidnight } = mount({ id: 0 });
		pass(10.5 * HOURS);
		expect(onMidnight).toHaveBeenCalledExactlyOnceWith(0);
	});

	test("a new id drops the one before it and is called at the same midnight", () => {
		const { onMidnight, rerender } = mount({ id: 1 });
		pass(5 * HOURS);
		rerender({ id: 2 });
		expect(vi.getTimerCount()).toBe(1);
		pass(5.5 * HOURS);
		expect(onMidnight).toHaveBeenCalledExactlyOnceWith(2);
	});

	test("an id that goes away leaves no timer", () => {
		const { onMidnight, rerender } = mount({ id: 1 });
		rerender({ id: null });
		expect(vi.getTimerCount()).toBe(0);
		pass(48 * HOURS);
		expect(onMidnight).not.toHaveBeenCalled();
	});

	test("leaving the page leaves no timer", () => {
		const { onMidnight, unmount } = mount({ id: 1 });
		unmount();
		expect(vi.getTimerCount()).toBe(0);
		pass(48 * HOURS);
		expect(onMidnight).not.toHaveBeenCalled();
	});

	test("a render with a new callback keeps the count and calls the newest one", () => {
		const { onMidnight, rerender } = mount({ id: 1 });
		const newest = vi.fn();
		pass(10 * HOURS);
		rerender({ id: 1, onMidnight: newest });
		pass(0.5 * HOURS);
		expect(newest).toHaveBeenCalledExactlyOnceWith(1);
		expect(onMidnight).not.toHaveBeenCalled();
	});

	test("a changed zone counts to that zone's midnight", () => {
		const { onMidnight, rerender } = mount({ id: 1 });
		rerender({ id: 1, timezone: "UTC" });
		pass(10.5 * HOURS);
		expect(onMidnight).not.toHaveBeenCalled();
		pass(5.5 * HOURS);
		expect(onMidnight).toHaveBeenCalledTimes(1);
	});
});
