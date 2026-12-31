import { onlineManager } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { renderHookInApp } from "@/hooks/__tests__/helpers";
import type { GoalWrite } from "../../lib/refresh";
import { useGoalMutation } from "../useGoalMutation";
import { gate, READS } from "./writes";

afterEach(() => onlineManager.setOnline(true));

const setup = (
	send: (text: string) => Promise<number>,
	changes: (answer: number, text: string) => GoalWrite = () => ({
		goals: "same",
		rows: "none",
	}),
) => renderHookInApp(() => useGoalMutation("test", send, changes));

test("what it changed comes from the answer and what was sent", async () => {
	const changes = vi.fn((): GoalWrite => ({ goals: "count", rows: "goal" }));
	const { result, queryClient } = setup(() => Promise.resolve(7), changes);
	const read = vi.spyOn(queryClient, "invalidateQueries");
	await act(() => result.current.mutateAsync("sent"));
	expect(changes).toHaveBeenCalledExactlyOnceWith(7, "sent");
	expect(read.mock.calls.map(([filters]) => filters?.queryKey?.[0])).toEqual([
		...READS.count,
		...READS.goalRows,
	]);
});

test("it settles only when the reads that follow have", async () => {
	const out = gate();
	const { result, queryClient } = setup(() => Promise.resolve(7));
	vi.spyOn(queryClient, "invalidateQueries").mockReturnValue(out.passed);
	const settled = vi.fn();
	await act(async () => {
		void result.current.mutateAsync("sent").then(settled);
	});
	await vi.waitFor(() => expect(result.current.isPending).toBe(true));
	expect(settled).not.toHaveBeenCalled();
	await act(async () => out.open());
	expect(settled).toHaveBeenCalledExactlyOnceWith(7);
});

test("offline it is sent and fails at once, never kept for later (D-241)", async () => {
	onlineManager.setOnline(false);
	const send = vi.fn(() => Promise.reject(new Error("no connection")));
	const { result, queryClient } = setup(send);
	const read = vi.spyOn(queryClient, "invalidateQueries");
	await act(() =>
		expect(result.current.mutateAsync("sent")).rejects.toThrow("no connection"),
	);
	expect(send).toHaveBeenCalledOnce();
	expect(read).not.toHaveBeenCalled();
});
