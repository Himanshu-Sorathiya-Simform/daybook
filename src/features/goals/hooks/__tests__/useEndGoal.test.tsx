import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import type { GoalList } from "@/lib/goals/answers";
import { isUuidV7 } from "@/lib/ids";
import { type EndingStamp, useEndGoal } from "../useEndGoal";
import { CHANGED, gate, PATH, VACATION } from "./writes";

const network = testNetwork();
const NOW = "2026-11-02T06:30:42.500Z";
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
});
afterEach(() => {
	vi.useRealTimers();
});
const SAVED = { goal: VACATION, transactions: [], currency: "INR" };
const list = (limit: number | null): GoalList => ({
	...GOLDEN_GOAL_LIST,
	summary: { ...GOLDEN_GOAL_LIST.summary, limit },
});

function setup(to: "completed" | "archived" = "archived", goals = list(3)) {
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFields: vi.fn((): string | null => null),
	};
	const view = renderHookInApp(() =>
		useEndGoal({ goal: VACATION, to, list: goals, ...handlers }),
	);
	const stamps: EndingStamp[] = [];
	const save = (choice: string) =>
		act(() =>
			view.result.current.save(choice, (stamp) => {
				stamps.push(stamp);
				return { state: to, changedAt: stamp.now.toISOString() };
			}),
		);
	return { ...view, ...handlers, stamps, save };
}

describe("useEndGoal (BR-F06-28, BR-F06-43)", () => {
	test.each([
		["completed", "complete"],
		["archived", "archive"],
	] as const)("a Goal that is %s is reported as %s", async (to, kind) => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { save, onSaved, onClose } = setup(to);
		await save("keep");
		expect(patches).toHaveLength(1);
		expect(patches[0]?.body).toEqual({ state: to, changedAt: NOW });
		expect(patches[0]?.headers.get("if-match")).toBe('"4"');
		expect(isUuidV7(patches[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind,
			before: VACATION,
			saved: SAVED,
			canUndo: true,
		});
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("with no place to come back to it cannot be undone (BR-F06-31)", async () => {
		route(network, "patch", PATH, () => ok(SAVED));
		// The Emergency fund alone fills the one place.
		const { save, onSaved } = setup("archived", list(1));
		await save("keep");
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ canUndo: false });
	});

	test("each choice keeps two ids of its own while the dialog is open", async () => {
		route(network, "patch", PATH, () => refuse(500, "internal"));
		const { save, stamps } = setup();
		await save("spent");
		await save("unallocated");
		await save("spent");
		const [spent, back, again] = stamps;
		expect(isUuidV7(spent?.withdrawalId)).toBe(true);
		expect(isUuidV7(spent?.secondId)).toBe(true);
		expect(spent?.secondId).not.toBe(spent?.withdrawalId);
		expect(back?.withdrawalId).not.toBe(spent?.withdrawalId);
		expect(back?.secondId).not.toBe(spent?.secondId);
		expect(again).toEqual(spent);
		expect(spent?.now).toEqual(new Date(NOW));
	});

	test("nothing to send sends nothing and keeps the dialog", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { result, onClose } = setup();
		await act(() => result.current.save("spent", () => null));
		expect(patches).toHaveLength(0);
		expect(onClose).not.toHaveBeenCalled();
	});

	test("one that changed elsewhere shows what ending it would leave, and Keep mine ends the saved one", async () => {
		const patches = route(network, "patch", PATH, (_request, index) =>
			index === 0 ?
				refuse(409, "version_conflict", { details: { current: CHANGED } })
			:	ok(SAVED),
		);
		const { save, result, onSaved } = setup();
		await save("keep");
		expect(result.current.conflict?.yours).toMatchObject({
			name: "Goa trip",
			state: "archived",
		});
		act(() => result.current.conflict?.onKeepMine());
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(patches[1]?.headers.get("if-match")).toBe('"9"');
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: CHANGED });
	});

	test("one that ended already on another device counts as done", async () => {
		const goal = { ...VACATION, state: "archived", version: 9 };
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current: goal } }),
		);
		const { save, onSaved } = setup();
		await save("keep");
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			saved: { goal, transactions: [], currency: "INR" },
		});
	});

	test("a locked Goal that cannot be completed says so with the limit", async () => {
		const goal = { ...VACATION, locked: true, version: 9 };
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current: goal } }),
		);
		const { save, result } = setup("completed", list(2));
		await save("keep");
		expect(result.current.conflict).toBeNull();
		expect(result.current.failure).toMatch(/\b2\b/);
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "patch", PATH, async () => {
			await out.passed;
			return ok(SAVED);
		});
		const { result, onClose } = setup();
		expect(result.current.isPending).toBe(false);
		act(
			() =>
				void result.current.save("keep", ({ now }) => ({
					state: "archived",
					changedAt: now.toISOString(),
				})),
		);
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});
