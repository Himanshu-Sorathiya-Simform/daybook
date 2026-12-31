import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { goalItem, GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { isUuidV7 } from "@/lib/ids";
import { useReopenGoal } from "../useReopenGoal";
import { gate, PATH } from "./writes";

const network = testNetwork({ restoreMocks: true });
const NOW = "2026-11-02T06:30:42.500Z";
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
});
afterEach(() => {
	vi.useRealTimers();
});

const ENDED = goalItem("vacation", {
	record: { state: "archived", completedAt: null, archivedAt: NOW, version: 4 },
} as Parameters<typeof goalItem>[1]);
const SAVED = {
	goal: { ...ENDED, state: "active", version: 5 },
	transactions: [],
	currency: "INR",
};
const full: GoalList = {
	...GOLDEN_GOAL_LIST,
	summary: { ...GOLDEN_GOAL_LIST.summary, activeCount: 3 },
};

function setup(list: GoalList | undefined = GOLDEN_GOAL_LIST) {
	const handlers = { onSaved: vi.fn(), onLimit: vi.fn(), onFailed: vi.fn() };
	const view = renderHookInApp(() => useReopenGoal({ list, ...handlers }));
	const reopen = (goal: GoalItem = ENDED) =>
		act(async () => view.result.current.reopen(goal));
	return { ...view, ...handlers, reopen };
}

describe("useReopenGoal (BR-F06-09)", () => {
	test("one PATCH to active, now, at the Goal's version, and it is reported", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { reopen, onSaved, onLimit, onFailed } = setup();
		await reopen();
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(patches).toHaveLength(1);
		expect(patches[0]?.body).toEqual({ state: "active", changedAt: NOW });
		expect(patches[0]?.headers.get("if-match")).toBe('"4"');
		expect(isUuidV7(patches[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(onSaved).toHaveBeenCalledWith({
			kind: "reopen",
			before: ENDED,
			saved: SAVED,
		});
		expect(onLimit).not.toHaveBeenCalled();
		expect(onFailed).not.toHaveBeenCalled();
	});

	test("with no free place it opens the popover and sends nothing (BR-F06-30)", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { reopen, onLimit, onFailed } = setup(full);
		await reopen();
		expect(onLimit).toHaveBeenCalledExactlyOnceWith(ENDED);
		expect(onFailed).not.toHaveBeenCalled();
		expect(patches).toHaveLength(0);
	});

	test("the server's own refusal at the limit opens it too", async () => {
		route(network, "patch", PATH, () => refuse(403, "premium_required"));
		const { reopen, onLimit, onFailed } = setup();
		await reopen();
		await vi.waitFor(() => expect(onLimit).toHaveBeenCalledOnce());
		expect(onLimit).toHaveBeenCalledWith(ENDED);
		expect(onFailed).not.toHaveBeenCalled();
	});

	test("offline it says so and sends nothing", async () => {
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { reopen, onFailed } = setup();
		await reopen();
		expect(onFailed).toHaveBeenCalledExactlyOnceWith(
			ENDED,
			"You are offline. Connect to save.",
		);
		expect(patches).toHaveLength(0);
	});

	test("before the Goals are read it does nothing", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const handlers = { onSaved: vi.fn(), onLimit: vi.fn(), onFailed: vi.fn() };
		const { result } = renderHookInApp(() =>
			useReopenGoal({ list: undefined, ...handlers }),
		);
		await act(async () => result.current.reopen(ENDED));
		expect(patches).toHaveLength(0);
		expect(handlers.onLimit).not.toHaveBeenCalled();
		expect(handlers.onFailed).not.toHaveBeenCalled();
	});

	test("a failure is told with the Goal it was about", async () => {
		route(network, "patch", PATH, () => refuse(500, "internal"));
		const { reopen, onFailed, onSaved } = setup();
		await reopen();
		await vi.waitFor(() => expect(onFailed).toHaveBeenCalledOnce());
		expect(onFailed).toHaveBeenCalledWith(
			ENDED,
			"The Goal could not be saved. Check your connection and try again.",
		);
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("of messages under fields the first is told", async () => {
		route(network, "patch", PATH, () =>
			refuse(422, "validation_failed", {
				fields: { state: "First.", changedAt: "Second." },
			}),
		);
		const { reopen, onFailed } = setup();
		await reopen();
		await vi.waitFor(() =>
			expect(onFailed).toHaveBeenCalledExactlyOnceWith(ENDED, "First."),
		);
	});

	test("one that changed elsewhere opens the conflict view, and Keep mine reopens the saved one", async () => {
		const current = { ...ENDED, version: 9, name: "Goa trip" };
		const patches = route(network, "patch", PATH, (_request, index) =>
			index === 0 ?
				refuse(409, "version_conflict", { details: { current } })
			:	ok(SAVED),
		);
		const { reopen, result, onSaved } = setup();
		await reopen();
		await vi.waitFor(() => expect(result.current.conflict).not.toBeNull());
		expect(result.current.conflict?.yours).toMatchObject({
			name: "Goa trip",
			state: "active",
		});
		act(() => result.current.conflict?.onKeepMine());
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(patches[1]?.headers.get("if-match")).toBe('"9"');
		expect(patches[1]?.body).toEqual({ state: "active", changedAt: NOW });
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: current });
	});

	test("one that another device reopened already counts as done", async () => {
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current: SAVED.goal } }),
		);
		const { reopen, onSaved } = setup();
		await reopen();
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			saved: { goal: SAVED.goal, transactions: [], currency: "INR" },
		});
	});

	test("while one is out it is pending, and another press waits for it", async () => {
		const out = gate();
		const patches = route(network, "patch", PATH, async () => {
			await out.passed;
			return ok(SAVED);
		});
		const { reopen, result, onSaved } = setup();
		expect(result.current.isPending).toBe(false);
		await reopen();
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		await reopen({ ...ENDED, name: "Another" });
		out.open();
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: ENDED });
		expect(patches).toHaveLength(1);
	});
});
