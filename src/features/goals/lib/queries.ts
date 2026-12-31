import { queryOptions, skipToken } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { goalKeys } from "@/lib/api/goals";
import { fetchEveryPage, rowsPagePath } from "@/lib/api/pages";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { SummaryAnswer } from "@/lib/transactions/answers";
import { DEFAULT_LIST, writeFilterQuery } from "@/lib/transactions/url";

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

/** F03's summary of one whole month: its spending and its To Goals (BR-F06-49, D-697). */
export function monthSummaryPath(month: Month, currency: CurrencyCode): string {
	const filter = { from: firstDayOf(month), to: lastDayOf(month) };
	return `/api/transactions/summary?${writeFilterQuery(filter, DEFAULT_LIST, { currency })}`;
}

/** That summary, under the Transactions root, so any write that moves a Transaction reads it
 * again. With no month it asks for nothing. */
export function monthSummaryOptions(month: Month | null, currency: CurrencyCode) {
	return queryOptions({
		queryKey: [QUERY_ROOTS.transactions, "monthSummary", month] as const,
		queryFn:
			month === null ? skipToken : (
				({ signal }) =>
					apiFetch<SummaryAnswer>(monthSummaryPath(month, currency), {
						signal,
					})
			),
	});
}
