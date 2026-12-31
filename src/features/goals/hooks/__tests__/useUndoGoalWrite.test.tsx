import { act } from "@testing-library/react";
import { expect, test } from "vitest";

import { ok, renderHookInApp, route, testNetwork } from "@/hooks/__tests__/helpers";
import type { UndoPlan } from "../../lib/notices";
import { useUndoGoalWrite } from "../useUndoGoalWrite";
import { READS, rereads } from "./writes";

const network = testNetwork();

test("one POST of the plan's body, and what the plan says changed is read again", async () => {
	const answer = { goals: [], deletedTransactions: 1, currency: "INR" };
	const posts = route(network, "post", "/api/goals/undo", () => ok(answer));
	const { result, queryClient } = renderHookInApp(() => useUndoGoalWrite());
	const read = rereads(queryClient);
	const plan: UndoPlan = {
		body: { transactions: [{ id: "row", version: 1 }], goal: null },
		changes: { goals: "state", rows: "expense" },
	};
	const undone = await act(() =>
		result.current.mutateAsync({ plan, idempotencyKey: "a-key" }),
	);
	expect(posts).toHaveLength(1);
	expect(posts[0]).toMatchObject({ method: "POST", body: plan.body });
	expect(posts[0]?.headers.get("idempotency-key")).toBe("a-key");
	expect(undone).toEqual(answer);
	expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
});
