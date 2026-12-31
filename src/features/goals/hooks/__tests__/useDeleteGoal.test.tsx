import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import type { GoalItem } from "@/lib/goals/answers";
import { isUuidV7 } from "@/lib/ids";
import { useDeleteGoal } from "../useDeleteGoal";
import { CHANGED, gate, PATH, READS, rereads, VACATION } from "./writes";

const network = testNetwork();
const EMPTY = { ...VACATION, transactionCount: 0 };

function setup(goal: GoalItem = VACATION) {
	const handlers = { onClose: vi.fn(), onSaved: vi.fn() };
	const view = renderHookInApp(() => useDeleteGoal({ goal, ...handlers }));
	const read = rereads(view.queryClient);
	const confirm = () => act(async () => view.result.current.confirm());
	return { ...view, ...handlers, read, confirm };
}

describe("useDeleteGoal (BR-F06-19, BR-F06-20)", () => {
	test("one DELETE at the Goal's version, with how many Transactions the dialog named", async () => {
		const deletes = route(network, "delete", PATH, () =>
			ok({ deletedTransactions: 3 }),
		);
		const { confirm, onSaved, onClose, read } = setup();
		await confirm();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(deletes).toHaveLength(1);
		expect(deletes[0]?.body).toEqual({ withTransactions: true, count: 3 });
		expect(deletes[0]?.headers.get("if-match")).toBe('"4"');
		expect(isUuidV7(deletes[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "delete",
			before: VACATION,
			deletedTransactions: 3,
		});
		expect(read()).toEqual([...READS.count, ...READS.goalRows]);
	});

	test("one without Transactions names none, and reads none again", async () => {
		const deletes = route(network, "delete", PATH, () =>
			ok({ deletedTransactions: 0 }),
		);
		const { confirm, onClose, read } = setup(EMPTY);
		await confirm();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(deletes[0]?.body).toEqual({});
		expect(read()).toEqual(READS.count);
	});

	test("one already gone counts as done, with what the dialog named", async () => {
		route(network, "delete", PATH, () => refuse(404, "not_found"));
		const { confirm, onSaved, onClose, result } = setup();
		await confirm();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ deletedTransactions: 3 });
		expect(result.current.failure).toBeNull();
	});

	test("a failure says it could not be deleted", async () => {
		route(network, "delete", PATH, () => refuse(500, "internal"));
		const { confirm, onSaved, onClose, result } = setup();
		await confirm();
		await vi.waitFor(() =>
			expect(result.current.failure).toBe(
				"The Goal could not be deleted. Check your connection and try again.",
			),
		);
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("another number of Transactions is the dialog's own line", async () => {
		route(network, "delete", PATH, () =>
			refuse(409, "has_dependents", { message: "It has 4 Transactions." }),
		);
		const { confirm, result, read } = setup();
		await confirm();
		await vi.waitFor(() =>
			expect(result.current.failure).toBe("It has 4 Transactions."),
		);
		expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
	});

	test("a message under a field is its line too: the first of them", async () => {
		route(network, "delete", PATH, () =>
			refuse(422, "validation_failed", {
				fields: { count: "First.", other: "Second." },
			}),
		);
		const { confirm, result } = setup();
		await confirm();
		await vi.waitFor(() => expect(result.current.failure).toBe("First."));
	});

	test("one that changed elsewhere asks again, and Delete anyway sends the saved version", async () => {
		const deletes = route(network, "delete", PATH, (_request, index) =>
			index === 0 ?
				refuse(409, "version_conflict", { details: { current: CHANGED } })
			:	ok({ deletedTransactions: 3 }),
		);
		const { confirm, result, onSaved } = setup();
		await confirm();
		await vi.waitFor(() => expect(result.current.conflict).not.toBeNull());
		expect(result.current.conflict).toMatchObject({
			isDelete: true,
			yours: VACATION,
			current: { version: 9 },
		});
		act(() => result.current.conflict?.onKeepMine());
		await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(deletes[1]?.headers.get("if-match")).toBe('"9"');
		expect(deletes[1]?.body).toEqual({ withTransactions: true, count: 3 });
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: CHANGED });
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "delete", PATH, async () => {
			await out.passed;
			return ok({ deletedTransactions: 3 });
		});
		const { confirm, result, onClose } = setup();
		expect(result.current.isPending).toBe(false);
		await confirm();
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});
