import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Month } from "@/lib/budgets/months";
import { dashboardOptions } from "../lib/queries";

/**
 * One month of the Dashboard: the summary and every widget's figures (F08 section 11). The
 * server renders and prefetches the page's month, so the browser reads it again only when a
 * finance write or a month change asks for it.
 *
 * While the next month loads, `data` is still the month read before, flagged by
 * `isPlaceholderData`, so the month picker keeps its range and the month menu its figures. The
 * page shows only a month's own figures: it uses `data` when `isPlaceholderData` is false, and
 * draws the skeletons otherwise (section 6).
 */
export function useDashboard(month: Month) {
	return useQuery({
		...dashboardOptions(month),
		placeholderData: keepPreviousData,
	});
}
