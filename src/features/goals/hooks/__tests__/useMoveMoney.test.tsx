import { act } from "@testing-library/react";
import { expect, test } from "vitest";

import { ok, renderHookInApp, route, testNetwork } from "@/hooks/__tests__/helpers";
import { useMoveMoney } from "../useMoveMoney";
import { PATH, READS, rereads } from "./writes";

const network = testNetwork();

test.each([
	["money between Goals reads Transactions", false, READS.goalRows],
	["an expense among them reads what shows expenses too", true, READS.expenseRows],
] as const)("%s", async (_name, hasExpense, rows) => {
	const posts = route(network, "post", `${PATH}/take-out`, () => ok({ done: 1 }));
	const { result, queryClient } = renderHookInApp(() =>
		useMoveMoney<{ done: number }>(),
	);
	const read = rereads(queryClient);
	const answer = await act(() =>
		result.current.mutateAsync({
			path: `${PATH}/take-out`,
			body: { amountMinor: 5 },
			hasExpense,
			idempotencyKey: "a-key",
		}),
	);
	expect(posts).toHaveLength(1);
	expect(posts[0]).toMatchObject({ method: "POST", body: { amountMinor: 5 } });
	expect(posts[0]?.headers.get("idempotency-key")).toBe("a-key");
	// Money changes no Goal's version.
	expect(posts[0]?.headers.get("if-match")).toBeNull();
	expect(answer).toEqual({ done: 1 });
	expect(read()).toEqual([...READS.same, ...rows]);
});
