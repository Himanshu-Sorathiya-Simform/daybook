import type { QueryClient } from "@tanstack/react-query";

import { type QueryRoot, QUERY_ROOTS } from "@/lib/api/query-keys";

/** What a confirmed Goal write did. */
export type GoalWrite = {
	/** To the user's Goals: `count` when their number changed (a create, a delete, the Undo of
	 * a create); `state` when a state or the choice of editable Goals did, or its Undo; `same`
	 * for an edit and for money alone. */
	goals: "same" | "state" | "count";
	/** To Transactions: none, contributions and withdrawals alone, or an expense among them. */
	rows: "none" | "goal" | "expense";
};

/**
 * After a confirmed Goal write, what F06 section 12 lists, among the areas built so far
 * (STATE-5):
 * - every Goals read, and every Dashboard read (D-295);
 * - when the number of Goals, a state or the choice changed, `/api/me`, whose locks the lapse
 *   banner reads (D-695);
 * - when the number changed, also the profile, whose currency lock counts Goals (BR-F02-14);
 * - when Transactions were written or deleted, every Transactions read; with an expense among
 *   them also Budgets, payees and Subscriptions, whose duplicate note reads expenses.
 * Analytics, Insights and the demo status join when their roots exist. The answer settles once
 * every refetch has, so a write's notice never sits beside the figures from before it.
 */
export async function refreshAfterGoalWrite(
	queryClient: QueryClient,
	{ goals, rows }: GoalWrite,
): Promise<void> {
	const roots: QueryRoot[] = [QUERY_ROOTS.goals, QUERY_ROOTS.dashboard];
	if (goals !== "same") roots.push(QUERY_ROOTS.me);
	if (goals === "count") roots.push(QUERY_ROOTS.profile);
	if (rows !== "none") roots.push(QUERY_ROOTS.transactions);
	if (rows === "expense")
		roots.push(
			QUERY_ROOTS.budgets,
			QUERY_ROOTS.payees,
			QUERY_ROOTS.subscriptions,
		);
	await Promise.all(
		roots.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
	);
}
