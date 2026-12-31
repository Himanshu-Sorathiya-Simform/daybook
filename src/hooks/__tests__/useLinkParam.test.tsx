import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useLinkParam } from "../useLinkParam";
import { useOpenParam } from "../useOpenParam";
import { urlHarness } from "./helpers";

afterEach(() => {
	vi.restoreAllMocks();
	window.history.replaceState(null, "", "/");
});

/** Mounts the hook for `choose` inside the URL seam. `useOpenParam`'s tests cover the rest of
 * what it does. */
function mount(search: string, isReady = true, options: { lag?: boolean } = {}) {
	const harness = urlHarness(search, "/goals", options);
	const onValue = vi.fn<(value: string) => void>();
	const view = renderHook(
		(props: { isReady: boolean }) =>
			useLinkParam("choose", props.isReady, (value) => onValue(value)),
		{ wrapper: harness.Url, initialProps: { isReady } },
	);
	return { ...harness, ...view, onValue };
}

describe("useLinkParam", () => {
	test("hands over the value and removes that parameter alone", async () => {
		const { onValue, calls } = mount("?x=1&choose=1");
		expect(onValue).toHaveBeenCalledExactlyOnceWith("1");
		await vi.waitFor(() => expect(calls).toHaveLength(1));
		expect(calls[0]).toEqual({ mode: "replace", href: "/goals?x=1" });
	});

	test.each(["", "?choose=", "?open=1", "?chooses=1"])(
		"%o is no such parameter: nothing happens",
		async (search) => {
			const { onValue, calls } = mount(search);
			await Promise.resolve();
			expect(onValue).not.toHaveBeenCalled();
			expect(calls).toEqual([]);
		},
	);

	test("waits until the page is ready, and keeps the parameter until then", async () => {
		const { onValue, calls, rerender } = mount("?choose=1", false);
		await Promise.resolve();
		expect(onValue).not.toHaveBeenCalled();
		expect(calls).toEqual([]);
		rerender({ isReady: true });
		expect(onValue).toHaveBeenCalledExactlyOnceWith("1");
		await vi.waitFor(() => expect(calls).toHaveLength(1));
	});

	test("renders before the router has dropped it do not hand it over again", async () => {
		const { onValue, calls, rerender, flush } = mount("?choose=1", true, {
			lag: true,
		});
		await vi.waitFor(() => expect(calls).toHaveLength(1));
		rerender({ isReady: true });
		expect(onValue).toHaveBeenCalledTimes(1);
		flush();
		rerender({ isReady: true });
		expect(onValue).toHaveBeenCalledTimes(1);
	});

	test("the same link later opens it again", async () => {
		const { onValue, calls, rerender } = mount("?choose=1");
		await vi.waitFor(() => expect(calls).toHaveLength(1));
		window.history.pushState(null, "", "/goals?choose=1");
		rerender({ isReady: true });
		await vi.waitFor(() => expect(onValue).toHaveBeenCalledTimes(2));
	});

	test("two parameters of one link are each read, and both are gone after", async () => {
		const harness = urlHarness("?open=a&choose=1", "/goals", { lag: true });
		const onOpen = vi.fn();
		const onChoose = vi.fn();
		renderHook(
			() => {
				useOpenParam([{ id: "a" }], onOpen);
				useLinkParam("choose", true, onChoose);
			},
			{ wrapper: harness.Url },
		);
		expect(onOpen).toHaveBeenCalledExactlyOnceWith({ id: "a" });
		expect(onChoose).toHaveBeenCalledExactlyOnceWith("1");
		await vi.waitFor(() => expect(harness.calls).toHaveLength(2));
		expect(window.location.search).toBe("");
	});
});
