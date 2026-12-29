import { useQuery } from "@tanstack/react-query";

import type { Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import { monthSummaryOptions } from "../lib/queries";
import type { MonthSpending } from "../lib/take-out";

/** A month's spending for "What changes" (BR-F06-49), asked for only while `isNeeded`. `null`
 * when it cannot be read, offline included, which leaves its line out. */
export function useMonthSpending(
	month: Month,
	currency: CurrencyCode,
	isNeeded: boolean,
): MonthSpending {
	const query = useQuery(monthSummaryOptions(isNeeded ? month : null, currency));
	if (query.data) return query.data.spendingMinor;
	return query.isError || query.fetchStatus === "paused" ? null : "loading";
}
