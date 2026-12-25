import { useMonthParam } from "@/hooks/useMonthParam";
import type { Month } from "@/lib/budgets/months";
import { dashboardHref, readDashboardMonth } from "../lib/url";

/** The Dashboard's month in its URL (BR-F08-01, D-645): the shared month rule of
 * `useMonthParam` with the Dashboard's range (any month the API answers) and the page's link. */
export function useDashboardUrl(current: Month) {
	return useMonthParam(current, { read: readDashboardMonth, href: dashboardHref });
}
