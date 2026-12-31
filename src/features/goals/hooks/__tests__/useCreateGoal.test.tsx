import { act } from "@testing-library/react";
import { expect, test } from "vitest";

import { ok, renderHookInApp, route, testNetwork } from "@/hooks/__tests__/helpers";
import type { Transaction } from "@/lib/transactions/model";
import { moved } from "../../lib/__tests__/transactions";
import { useCreateGoal } from "../useCreateGoal";
import { READS, rereads, VACATION } from "./writes";

const network = testNetwork();
const BODY = {
	id: VACATION.id,
	name: "Vacation",
	targetMinor: 3000000,
	currency: "INR",
	targetDate: null,
	icon: "plane",
	color: "teal",
	createdAt: "2026-11-02T06:30:00.000Z",
} as const;

async function create(transactions: Transaction[]) {
	const answer = { goal: VACATION, transactions, currency: "INR" };
	const posts = route(network, "post", "/api/goals", () => ok(answer, 201));
	const { result, queryClient } = renderHookInApp(() => useCreateGoal());
	const read = rereads(queryClient);
	const saved = await act(() =>
		result.current.mutateAsync({ body: BODY, idempotencyKey: "a-key" }),
	);
	return { posts, saved, answer, read };
}

test("one POST with the body and the press's key, and the answer comes back", async () => {
	const { posts, saved, answer, read } = await create([]);
	expect(posts).toHaveLength(1);
	expect(posts[0]).toMatchObject({ method: "POST", body: BODY });
	expect(posts[0]?.headers.get("idempotency-key")).toBe("a-key");
	expect(saved).toEqual(answer);
	expect(read()).toEqual(READS.count);
});

test("with an opening amount Transactions are read again too", async () => {
	const { read } = await create([moved(1, "2026-11-02", 500000)]);
	expect(read()).toEqual([...READS.count, ...READS.goalRows]);
});
