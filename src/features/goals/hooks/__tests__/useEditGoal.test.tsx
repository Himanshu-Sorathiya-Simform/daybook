import { act } from "@testing-library/react";
import { expect, test } from "vitest";

import { ok, renderHookInApp, route, testNetwork } from "@/hooks/__tests__/helpers";
import { useEditGoal } from "../useEditGoal";
import { PATH, READS, rereads, VACATION } from "./writes";

const network = testNetwork();

test("one PATCH of what changed, at the version it was made against", async () => {
	const answer = { goal: VACATION, transactions: [], currency: "INR" };
	const patches = route(network, "patch", PATH, () => ok(answer));
	const { result, queryClient } = renderHookInApp(() => useEditGoal());
	const read = rereads(queryClient);
	const saved = await act(() =>
		result.current.mutateAsync({
			id: VACATION.id,
			version: 4,
			body: { name: "Goa" },
			idempotencyKey: "a-key",
		}),
	);
	expect(patches).toHaveLength(1);
	expect(patches[0]?.body).toEqual({ name: "Goa" });
	expect(patches[0]?.headers.get("if-match")).toBe('"4"');
	expect(patches[0]?.headers.get("idempotency-key")).toBe("a-key");
	expect(saved).toEqual(answer);
	expect(read()).toEqual(READS.same);
});
