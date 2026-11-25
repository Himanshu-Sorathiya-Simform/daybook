import { queryOptions, skipToken } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import type { Month } from "@/lib/budgets/months";
import type { DashboardAnswer, LayoutAnswer } from "@/lib/dashboard/answers";
import type { ListAnswer } from "@/lib/transactions/answers";
import { dashboardKeys, layoutKeys } from "./keys";
import { dashboardPath, dayPath, LAYOUT_PATH } from "./paths";

/** Every figure of one month: the summary and each widget's data (BR-F08-03). */
export function dashboardOptions(month: Month) {
	return queryOptions({
		queryKey: dashboardKeys.month(month),
		queryFn: ({ signal }) =>
			apiFetch<DashboardAnswer>(dashboardPath(month), { signal }),
	});
}

/** The first rows of one day, with its group totals, for the day popover (BR-F08-31). With no
 * date it asks for nothing. */
export function dayTransactionsOptions(date: string | null) {
	return queryOptions({
		queryKey: dashboardKeys.day(date),
		queryFn:
			date === null ? skipToken : (
				({ signal }) => apiFetch<ListAnswer>(dayPath(date), { signal })
			),
	});
}

/** The user's live saved views, Overview not among them (BR-F08-22). */
export function layoutOptions() {
	return queryOptions({
		queryKey: layoutKeys.views(),
		queryFn: ({ signal }) => apiFetch<LayoutAnswer>(LAYOUT_PATH, { signal }),
	});
}
