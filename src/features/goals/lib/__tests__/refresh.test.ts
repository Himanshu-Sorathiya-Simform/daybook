import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, test } from "vitest";

import { goalKeys } from "@/lib/api/goals";
import { ME_KEY } from "@/lib/api/me";
import { createQueryClient } from "@/lib/api/query-client";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import { type GoalWrite, refreshAfterGoalWrite } from "../refresh";

const KEYS = {
	list: goalKeys.list(),
	goalTransactions: goalKeys.transactions("abc"),
	dashboardMonth: [QUERY_ROOTS.dashboard, "month", "2026-11"],
	dashboardOtherMonth: [QUERY_ROOTS.dashboard, "month", "2026-10"],
	dashboardDay: [QUERY_ROOTS.dashboard, "day", "2026-11-01"],
	me: ME_KEY,
	profile: [QUERY_ROOTS.profile],
	transactionList: [QUERY_ROOTS.transactions, "list", {}],
	transactionSummary: [QUERY_ROOTS.transactions, "summary", {}],
	budgets: [QUERY_ROOTS.budgets, "month", "2026-11"],
	payees: [QUERY_ROOTS.payees, "list"],
	duplicates: [QUERY_ROOTS.subscriptions, "duplicates", "Netflix", "", ""],
	views: [QUERY_ROOTS.transactionViews, "list"],
	layout: [QUERY_ROOTS.layout, "views"],
} as const;
type Name = keyof typeof KEYS;

const ALWAYS: Name[] = [
	"list",
	"goalTransactions",
	"dashboardMonth",
	"dashboardOtherMonth",
	"dashboardDay",
];
const ROWS: Name[] = ["transactionList", "transactionSummary"];
const EXPENSE: Name[] = ["budgets", "payees", "duplicates"];

let stops: (() => void)[] = [];
afterEach(() => {
	for (const stop of stops) stop();
	stops = [];
});

/** The reads a write refetches, each watched like a mounted page. */
async function refreshed(write: GoalWrite) {
	const queryClient = createQueryClient();
	const fetched: Name[] = [];
	for (const name of Object.keys(KEYS) as Name[]) {
		queryClient.setQueryData(KEYS[name], { seeded: name });
		const observer = new QueryObserver(queryClient, {
			queryKey: KEYS[name] as readonly unknown[],
			queryFn: () => {
				fetched.push(name);
				return { refetched: name };
			},
			staleTime: Infinity,
		});
		stops.push(observer.subscribe(() => {}));
	}
	await refreshAfterGoalWrite(queryClient, write);
	return fetched.sort();
}

describe("refreshAfterGoalWrite (F06 section 12, D-695)", () => {
	// AC-F06-37: an edit and a contribution do not refetch /api/me.
	test.each<[string, GoalWrite, Name[]]>([
		["an edit", { goals: "same", rows: "none" }, []],
		[
			"money in, a take-out or a share out",
			{ goals: "same", rows: "goal" },
			ROWS,
		],
		[
			"a take-out that was spent",
			{ goals: "same", rows: "expense" },
			[...ROWS, ...EXPENSE],
		],
		["a state change or a choice", { goals: "state", rows: "none" }, ["me"]],
		[
			"a state change that returned money",
			{ goals: "state", rows: "goal" },
			["me", ...ROWS],
		],
		[
			"a state change whose money was spent",
			{ goals: "state", rows: "expense" },
			["me", ...ROWS, ...EXPENSE],
		],
		["a create", { goals: "count", rows: "none" }, ["me", "profile"]],
		[
			"a create with an opening amount, or a delete with Transactions",
			{ goals: "count", rows: "goal" },
			["me", "profile", ...ROWS],
		],
	])("%s refetches exactly what it moved", async (_what, write, more) => {
		expect(await refreshed(write)).toEqual([...ALWAYS, ...more].sort());
	});

	test("a read nobody watches is marked stale, for when it next shows", async () => {
		const queryClient = createQueryClient();
		queryClient.setQueryData(goalKeys.list(), { seeded: true });
		await refreshAfterGoalWrite(queryClient, { goals: "same", rows: "none" });
		expect(queryClient.getQueryState(goalKeys.list())?.isInvalidated).toBe(true);
	});

	test("settles only once the refetches have", async () => {
		const queryClient = createQueryClient();
		let release = () => {};
		const slow = new Promise<void>((resolve) => {
			release = resolve;
		});
		queryClient.setQueryData(KEYS.list, { seeded: true });
		const observer = new QueryObserver(queryClient, {
			queryKey: KEYS.list as readonly unknown[],
			queryFn: () => slow.then(() => ({ refetched: true })),
			staleTime: Infinity,
		});
		stops.push(observer.subscribe(() => {}));
		let done = false;
		const pending = refreshAfterGoalWrite(queryClient, {
			goals: "same",
			rows: "none",
		}).then(() => {
			done = true;
		});
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(done).toBe(false);
		release();
		await pending;
		expect(queryClient.getQueryData(KEYS.list)).toEqual({ refetched: true });
	});

	test("with nothing cached it settles at once", async () => {
		await expect(
			refreshAfterGoalWrite(createQueryClient(), {
				goals: "count",
				rows: "expense",
			}),
		).resolves.toBeUndefined();
	});
});
