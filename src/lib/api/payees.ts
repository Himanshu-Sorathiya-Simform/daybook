import { queryOptions } from "@tanstack/react-query";

import { lowercase } from "@/lib/text";
import type { PayeesAnswer } from "@/lib/transactions/answers";
import { apiFetch } from "./client";
import { QUERY_ROOTS } from "./query-keys";

const PAYEES = [QUERY_ROOTS.payees] as const;

/** The payees area's keys. Payee text is matched without case on the server (BR-F03-61,
 * BR-F03-62), so its keys hold it lowered as Postgres lowers it (D-497). */
export const payeeKeys = {
	all: PAYEES,
	list: () => [...PAYEES, "list"] as const,
	search: (q: string) => [...PAYEES, "search", lowercase(q)] as const,
	history: (payee: string, months: number) =>
		[...PAYEES, "history", lowercase(payee), months] as const,
};

/** The payee list changes only with a write, which refreshes it, or on another device. */
export const PAYEES_STALE_MS = 5 * 60_000;

/** The payee suggestions, or a server search of them (BR-F03-44, BR-F03-61). */
export function payeesPath(q?: string): string {
	return q === undefined ? "/api/payees" : (
			`/api/payees?q=${encodeURIComponent(q)}`
		);
}

/** The 200 payee suggestions and the category counts (BR-F03-44). Every dialog that suggests
 * payees reads this one entry, so a dialog opened after another has them at once. */
export function payeesOptions() {
	return queryOptions({
		queryKey: payeeKeys.list(),
		queryFn: ({ signal }) => apiFetch<PayeesAnswer>(payeesPath(), { signal }),
		staleTime: PAYEES_STALE_MS,
	});
}

/** The server's payee search, for `q` as `payeeQueryText` gives it (BR-F03-61). */
export function payeeSearchOptions(q: string) {
	return queryOptions({
		queryKey: payeeKeys.search(q),
		queryFn: ({ signal }) => apiFetch<PayeesAnswer>(payeesPath(q), { signal }),
	});
}
