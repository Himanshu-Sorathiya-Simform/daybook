import { useQuery } from "@tanstack/react-query";

import type { Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import { type MonthFigure, monthFigure } from "../lib/month-figure";
import { monthSummaryOptions } from "../lib/queries";

/** A month's spending for "What changes" (BR-F06-49), asked for only while `isNeeded`. */
export function useMonthSpending(
	month: Month,
	currency: CurrencyCode,
	isNeeded: boolean,
): MonthFigure {
	return monthFigure(
		useQuery(monthSummaryOptions(isNeeded ? month : null, currency)),
		(summary) => summary.spendingMinor,
	);
}
