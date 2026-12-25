import { useMonthParam } from "@/hooks/useMonthParam";
import type { Month } from "@/lib/budgets/months";
import { budgetsHref, readMonthParam } from "../lib/url";

/** The Budgets page's month in its URL (BR-F04-14, D-566): the shared month rule of
 * `useMonthParam` with the Budgets range (36 months back, 12 ahead) and the page's link. */
export function useBudgetsUrl(current: Month) {
	return useMonthParam(current, { read: readMonthParam, href: budgetsHref });
}
