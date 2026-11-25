import { useQuery } from "@tanstack/react-query";

import type { Month } from "@/lib/budgets/months";
import { dashboardOptions } from "../lib/queries";

/** One month of the Dashboard: the summary and every widget's figures (F08 section 11). The
 * server renders and prefetches the page's month, so the browser reads it again only when a
 * finance write or a month change asks for it. */
export function useDashboard(month: Month) {
	return useQuery(dashboardOptions(month));
}
