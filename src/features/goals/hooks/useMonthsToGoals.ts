import { useQueries } from "@tanstack/react-query";

import type { Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import { type MonthFigure, monthFigure } from "../lib/month-figure";
import { monthSummaryOptions } from "../lib/queries";

/** To Goals of each of `months`, in their order, for what a delete changes (BR-F06-49). */
export function useMonthsToGoals(
	months: readonly Month[],
	currency: CurrencyCode,
): MonthFigure[] {
	return useQueries({
		queries: months.map((month) => monthSummaryOptions(month, currency)),
	}).map((query) => monthFigure(query, (summary) => summary.toGoalsMinor));
}
