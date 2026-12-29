import { queryOptions, skipToken } from "@tanstack/react-query";

import { goalKeys } from "@/lib/api/goals";
import { fetchEveryPage, rowsPagePath } from "@/lib/api/pages";

/** One page of a Goal's Transactions, newest first, for its chart and its latest rows. */
export function goalTransactionsPath(id: string, cursor: string | null): string {
	return rowsPagePath([`goal=${encodeURIComponent(id)}`], cursor);
}

/** Every Transaction of one Goal, whole, for the progress chart and "Money in and out"
 * (BR-F06-38, BR-F06-23). With no id it asks for nothing. */
export function goalTransactionsOptions(id: string | null) {
	return queryOptions({
		queryKey: goalKeys.transactions(id),
		queryFn:
			id === null ? skipToken : (
				({ signal }) =>
					fetchEveryPage(
						(cursor) => goalTransactionsPath(id, cursor),
						signal,
					)
			),
	});
}
