import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import { GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import { isUuidV7 } from "@/lib/ids";
import { useChooseGoals } from "../useChooseGoals";
import { gate, READS, rereads, VACATION } from "./writes";

const network = testNetwork();
const EDITABLE = "/api/goals/editable";
const CHOICE = [VACATION.id];

function setup() {
	const onClose = vi.fn();
	const view = renderHookInApp(() => useChooseGoals({ onClose }));
	const read = rereads(view.queryClient);
	const save = () => act(() => view.result.current.save(CHOICE));
	return { ...view, onClose, read, save };
}

describe("useChooseGoals (BR-F06-13)", () => {
	test("one PUT of the choice; its answer is the page's list at once", async () => {
		const puts = route(network, "put", EDITABLE, () => ok(GOLDEN_GOAL_LIST));
		const { save, onClose, queryClient, read } = setup();
		await save();
		expect(puts).toHaveLength(1);
		expect(puts[0]?.body).toEqual({ goalIds: CHOICE });
		expect(isUuidV7(puts[0]?.headers.get("idempotency-key"))).toBe(true);
		expect(queryClient.getQueryData(goalKeys.list())).toEqual(GOLDEN_GOAL_LIST);
		expect(onClose).toHaveBeenCalledOnce();
		expect(read()).toEqual(READS.state);
	});

	test("a failure is the dialog's line until it is cleared, and the list stays", async () => {
		route(network, "put", EDITABLE, () => refuse(500, "internal"));
		const { save, result, onClose, queryClient } = setup();
		await save();
		expect(result.current.failure).toBe(
			"Your choice could not be saved. Check your connection and try again.",
		);
		expect(onClose).not.toHaveBeenCalled();
		expect(queryClient.getQueryData(goalKeys.list())).toBeUndefined();
		act(() => result.current.clearFailure());
		expect(result.current.failure).toBeNull();
	});

	test("a message under a field is that line too: the first of them", async () => {
		route(network, "put", EDITABLE, () =>
			refuse(422, "validation_failed", {
				fields: { goalIds: "First.", other: "Second." },
			}),
		);
		const { save, result } = setup();
		await save();
		expect(result.current.failure).toBe("First.");
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "put", EDITABLE, async () => {
			await out.passed;
			return ok(GOLDEN_GOAL_LIST);
		});
		const { result, onClose } = setup();
		expect(result.current.isPending).toBe(false);
		act(() => void result.current.save(CHOICE));
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});
