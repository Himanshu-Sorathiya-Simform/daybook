import type { UseQueryResult } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { useNotKeptOffline } from "../useNotKeptOffline";

afterEach(() => {
	vi.restoreAllMocks();
});

function turn(state: "online" | "offline") {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(state === "online");
	act(() => {
		window.dispatchEvent(new Event(state));
	});
}

const refetch = () => {};
const loaded = {
	data: { year: 2026 },
	error: null,
	status: "success",
	fetchStatus: "idle",
	isPending: false,
	isLoading: false,
	isSuccess: true,
	isError: false,
	isFetching: false,
	isPaused: false,
	refetch,
} as unknown as UseQueryResult<{ year: number }, Error>;
/** A failed read that is being tried again: every flag the hook clears is set. */
const failing = {
	data: undefined,
	error: new Error("No answer"),
	status: "error",
	fetchStatus: "fetching",
	isPending: false,
	isLoading: true,
	isSuccess: false,
	isError: true,
	isFetching: true,
	isPaused: false,
	refetch,
} as unknown as UseQueryResult<{ year: number }, Error>;

/** A read that never ran, with whatever else the query carries. */
const NEVER_RAN = {
	data: undefined,
	error: null,
	status: "pending",
	fetchStatus: "paused",
	isPending: true,
	isLoading: false,
	isSuccess: false,
	isError: false,
	isFetching: false,
	isPaused: true,
	refetch,
};

test("online, the read passes through untouched", () => {
	const { result } = renderHook(() => useNotKeptOffline(loaded));
	expect(result.current).toBe(loaded);
});

test.each([
	["a result read earlier", loaded],
	["a failed read being tried again", failing],
])("offline, %s reads as one that never ran", (_name, query) => {
	turn("offline");
	const { result } = renderHook(() => useNotKeptOffline(query));
	expect(result.current).toStrictEqual(NEVER_RAN);
});

test("the result goes with the connection and is back at once", () => {
	const { result } = renderHook(() => useNotKeptOffline(loaded));
	turn("offline");
	expect(result.current.data).toBeUndefined();
	turn("online");
	expect(result.current).toBe(loaded);
});
