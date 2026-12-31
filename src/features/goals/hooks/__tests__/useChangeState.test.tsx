import { act } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import type { GoalStateInput } from "@/lib/goals/schemas";
import { RefusedError } from "../../lib/write-errors";
import { useChangeState } from "../useChangeState";
import { CHANGED, PATH, READS, rereads, VACATION } from "./writes";

const network = testNetwork();
const changedAt = "2026-11-02T06:30:00.000Z";
const ARCHIVE: GoalStateInput = { state: "archived", changedAt };
const AT = { occurredAt: changedAt, createdAt: changedAt };
const takeOut = (to: object) =>
	({
		...ARCHIVE,
		money: { kind: "take-out", id: "one", ...AT, to },
	}) as unknown as GoalStateInput;

function setup() {
	const { result, queryClient } = renderHookInApp(() => useChangeState());
	const read = rereads(queryClient);
	const change = (body: GoalStateInput) =>
		act(() =>
			result.current.mutateAsync({
				goal: VACATION,
				body,
				idempotencyKey: "a-key",
				limit: 3,
				currency: "INR",
			}),
		);
	return { change, read };
}

describe("useChangeState (BR-F06-43)", () => {
	test("one PATCH at the version the user saw, with the press's key", async () => {
		const answer = { goal: VACATION, transactions: [], currency: "INR" };
		const patches = route(network, "patch", PATH, () => ok(answer));
		const { change } = setup();
		expect(await change(ARCHIVE)).toEqual(answer);
		expect(patches).toHaveLength(1);
		expect(patches[0]?.body).toEqual(ARCHIVE);
		expect(patches[0]?.headers.get("if-match")).toBe('"4"');
		expect(patches[0]?.headers.get("idempotency-key")).toBe("a-key");
	});

	test.each([
		["nothing moved reads no Transactions", ARCHIVE, []],
		[
			"money that stays reads none either",
			{ ...ARCHIVE, money: { kind: "keep" } } as unknown as GoalStateInput,
			[],
		],
		[
			"money given back reads Transactions",
			takeOut({ kind: "unallocated" }),
			READS.goalRows,
		],
		[
			"money moved to a Goal too",
			takeOut({ kind: "goal", goalId: "g", id: "two" }),
			READS.goalRows,
		],
		[
			"money spent reads what shows expenses as well",
			takeOut({ kind: "expense", id: "two" }),
			READS.expenseRows,
		],
	])("%s", async (_name, body, rows) => {
		route(network, "patch", PATH, () =>
			ok({ goal: VACATION, transactions: [], currency: "INR" }),
		);
		const { change, read } = setup();
		await change(body);
		expect(read()).toEqual([...READS.state, ...rows]);
	});

	test("one that is already as asked counts as done, with an answer made here", async () => {
		const current = { ...CHANGED, state: "archived" };
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current } }),
		);
		const { change, read } = setup();
		expect(await change(ARCHIVE)).toEqual({
			goal: current,
			transactions: [],
			currency: "INR",
		});
		expect(read()).toEqual(READS.state);
	});

	test("one that ended another way says so", async () => {
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", {
				details: { current: { ...VACATION, state: "completed" } },
			}),
		);
		const { change, read } = setup();
		await expect(change(ARCHIVE)).rejects.toThrow(RefusedError);
		expect(read()).toEqual([]);
	});
});
