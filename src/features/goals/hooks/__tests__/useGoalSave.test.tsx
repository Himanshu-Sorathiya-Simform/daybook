import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { isUuidV7 } from "@/lib/ids";
import { type FormValues, startValues } from "../../lib/form";
import { useGoalSave } from "../useGoalSave";
import { CHANGED, gate, PATH, VACATION } from "./writes";

const network = testNetwork();
const NOW = "2026-11-02T06:30:42.500Z";
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
});
afterEach(() => {
	vi.useRealTimers();
});

const NEW: FormValues = {
	...startValues(null, {}, GOLDEN_FORMATS),
	name: "Car",
	target: "5000",
	opening: "100",
	plan: "none",
};
const EDIT = startValues(VACATION, {}, GOLDEN_FORMATS);
const SAVED = { goal: VACATION, transactions: [], currency: "INR" };

function setup(goal: GoalItem | null) {
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFields: vi.fn((): string | null => null),
	};
	const view = renderHookInApp(() =>
		useGoalSave({ goal, formats: GOLDEN_FORMATS, ...handlers }),
	);
	const save = (values: FormValues) => act(() => view.result.current.save(values));
	return { ...view, ...handlers, save };
}
type Sent = { id: string; opening?: { id: string } };

describe("a new Goal (BR-F06-27)", () => {
	test("is one POST with ids of its own, dated now, and reported as saved", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(SAVED, 201));
		const { save, onSaved, onClose } = setup(null);
		await save(NEW);
		expect(posts).toHaveLength(1);
		expect(posts[0]?.body).toMatchObject({
			name: "Car",
			targetMinor: 500000,
			targetDate: null,
			createdAt: NOW,
			opening: { amountMinor: 10000 },
		});
		const { id, opening } = posts[0]?.body as Sent;
		expect(isUuidV7(id)).toBe(true);
		expect(isUuidV7(opening?.id)).toBe(true);
		expect(opening?.id).not.toBe(id);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "create",
			saved: SAVED,
		});
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("saved again after no answer it keeps its ids, with a new key", async () => {
		const posts = route(network, "post", "/api/goals", (_request, index) =>
			index === 0 ? refuse(500, "internal") : ok(SAVED, 201),
		);
		const { save, onClose } = setup(null);
		await save(NEW);
		expect(onClose).not.toHaveBeenCalled();
		await save(NEW);
		const [first, second] = posts.map((each) => each.body as Sent);
		expect(second?.id).toBe(first?.id);
		expect(second?.opening?.id).toBe(first?.opening?.id);
		const keys = posts.map((each) => each.headers.get("idempotency-key"));
		expect(keys.every(isUuidV7)).toBe(true);
		expect(keys[0]).not.toBe(keys[1]);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("a target that cannot be read sends nothing and keeps the form", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(SAVED));
		const { save, onClose, onSaved } = setup(null);
		await save({ ...NEW, target: "much" });
		expect(posts).toHaveLength(0);
		expect(onClose).not.toHaveBeenCalled();
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("should the server ever call it changed, both sides are the saved Goal", async () => {
		route(network, "post", "/api/goals", () =>
			refuse(409, "version_conflict", { details: { current: CHANGED } }),
		);
		const { save, result } = setup(null);
		await save(NEW);
		expect(result.current.conflict?.yours).toEqual(CHANGED);
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "post", "/api/goals", async () => {
			await out.passed;
			return ok(SAVED, 201);
		});
		const { result, onClose } = setup(null);
		expect(result.current.isPending).toBe(false);
		act(() => void result.current.save(NEW));
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});

describe("an edit (BR-F06-03, BR-F06-27)", () => {
	const RENAMED = { ...EDIT, name: "Goa" };

	test("is one PATCH of what changed, at the version the form opened with", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { save, onSaved, onClose } = setup(VACATION);
		await save(RENAMED);
		expect(patches).toHaveLength(1);
		expect(patches[0]?.body).toEqual({ name: "Goa" });
		expect(patches[0]?.headers.get("if-match")).toBe('"4"');
		expect(isUuidV7(patches[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "edit",
			before: VACATION,
			sent: { name: "Goa" },
			saved: SAVED,
		});
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("with nothing changed it only closes", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { save, onSaved, onClose } = setup(VACATION);
		await save(EDIT);
		expect(patches).toHaveLength(0);
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("Keep mine sends the same change at the saved version, and Undo goes back to that Goal", async () => {
		const patches = route(network, "patch", PATH, (_request, index) =>
			index === 0 ?
				refuse(409, "version_conflict", { details: { current: CHANGED } })
			:	ok(SAVED),
		);
		const { save, result, onSaved } = setup(VACATION);
		await save(RENAMED);
		expect(result.current.conflict?.yours).toMatchObject({
			name: "Goa",
			targetMinor: CHANGED.targetMinor,
			state: "active",
		});
		act(() => result.current.conflict?.onKeepMine());
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(patches[1]?.body).toEqual({ name: "Goa" });
		expect(patches[1]?.headers.get("if-match")).toBe('"9"');
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: CHANGED });
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "patch", PATH, async () => {
			await out.passed;
			return ok(SAVED);
		});
		const { result, onClose } = setup(VACATION);
		act(() => void result.current.save(RENAMED));
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});
