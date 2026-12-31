import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { isUuidV7 } from "@/lib/ids";
import { subscriptionAnswer, subscriptionItem } from "../../lib/__tests__/fixtures";
import type { SubscriptionDeleted } from "../../lib/types";
import { ok, refuse, renderHookInApp, route, testNetwork } from "./helpers";
import { useDeleteWrite } from "../useDeleteWrite";

const network = testNetwork();

const NETFLIX = subscriptionItem("netflix", { version: 4 });
const PATH = `/api/subscriptions/${NETFLIX.id}`;
const BODY = { changedAt: "2026-11-02T06:30:00.000Z" };
const DELETED: SubscriptionDeleted = {
	changeDate: "2026-11-02",
	chargesCreated: 0,
	chargesKept: 2,
	chargesDeleted: 0,
	months: [],
};

function setup() {
	const handlers = { onClose: vi.fn(), onDeleted: vi.fn() };
	const view = renderHookInApp(() => useDeleteWrite(handlers));
	const submit = () =>
		act(async () => {
			await view.result.current.submit(BODY, NETFLIX);
		});
	return { ...view, ...handlers, submit };
}

describe("useDeleteWrite (BR-F05-14, BR-F05-44)", () => {
	test("sends one DELETE at the version it was opened at, reports it and closes", async () => {
		const deletes = route(network, "delete", PATH, () => ok(DELETED));
		const { submit, onDeleted, onClose } = setup();
		await submit();
		expect(deletes).toHaveLength(1);
		expect(deletes[0]?.body).toEqual(BODY);
		expect(deletes[0]?.headers.get("if-match")).toBe('"4"');
		expect(isUuidV7(deletes[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(onDeleted).toHaveBeenCalledExactlyOnceWith({
			kind: "delete",
			before: NETFLIX,
			saved: DELETED,
		});
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("one already gone counts as done", async () => {
		route(network, "delete", PATH, () => refuse(404, "not_found"));
		const { submit, onClose, result } = setup();
		await submit();
		expect(onClose).toHaveBeenCalledOnce();
		expect(result.current.refusal.failure).toBeNull();
	});

	test("a failure says it could not be deleted", async () => {
		route(network, "delete", PATH, () => refuse(500, "internal_error"));
		const { submit, onClose, onDeleted, result } = setup();
		await submit();
		expect(result.current.refusal.failure).toBe(
			"The Subscription could not be deleted. Check your connection and try again.",
		);
		expect(onDeleted).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("a 409 keeps the delete to send again, and Delete anyway sends it at the saved version", async () => {
		const current = subscriptionAnswer("netflix", { version: 9 });
		let answer = () => {};
		const held = new Promise<void>((resolve) => (answer = resolve));
		const deletes = route(network, "delete", PATH, async (_, index) => {
			if (index === 0)
				return refuse(409, "version_conflict", {
					message: "m",
					details: { current },
				});
			await held;
			return ok(DELETED);
		});
		const { submit, result, onClose } = setup();
		await submit();
		expect(result.current.conflictView?.conflict).toEqual({
			current,
			request: { kind: "delete", id: NETFLIX.id, body: BODY },
		});
		expect(result.current.conflictView?.isPending).toBe(false);
		act(() => result.current.conflictView?.onKeepMine());
		await vi.waitFor(() =>
			expect(result.current.conflictView?.isPending).toBe(true),
		);
		answer();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(deletes[1]?.headers.get("if-match")).toBe('"9"');
		expect(deletes[1]?.body).toEqual(BODY);
	});
});
