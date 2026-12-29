import { useQuery } from "@tanstack/react-query";

import { goalTransactionsOptions } from "../lib/queries";

/** Every Transaction of one Goal, newest first (BR-F06-38). With no id it reads nothing. */
export function useGoalTransactions(id: string | null) {
	return useQuery(goalTransactionsOptions(id));
}
