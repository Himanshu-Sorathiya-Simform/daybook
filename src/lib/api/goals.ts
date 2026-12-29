import { queryOptions } from "@tanstack/react-query";

import type { GoalList } from "@/lib/goals/answers";
import { apiFetch } from "./client";
import { QUERY_ROOTS } from "./query-keys";

const GOALS = [QUERY_ROOTS.goals] as const;

/** The Goals area's keys (STATE-5). One Goal's Transactions are an F03 read, but every write
 * that moves them moves the Goal too, so they sit under this root and one invalidation
 * refreshes both. A `null` id is a read still waiting for one. */
export const goalKeys = {
	all: GOALS,
	list: () => [...GOALS, "list"] as const,
	transactions: (id: string | null) => [...GOALS, "transactions", id] as const,
};

/** The list and a create (F06 section 11). */
export const GOALS_PATH = "/api/goals";

/** Every Goal with its figures and lock, and the summary (F06 section 11). The Transactions
 * panel and dialog read a Goal's state from this same entry (D-696). */
export function goalListOptions() {
	return queryOptions({
		queryKey: goalKeys.list(),
		queryFn: ({ signal }) => apiFetch<GoalList>(GOALS_PATH, { signal }),
	});
}
