import { useQuery } from "@tanstack/react-query";

import { dayTransactionsOptions } from "../lib/queries";

/** The day popover's rows and totals (BR-F08-31). `null` while no day is selected asks for
 * nothing. */
export function useDayTransactions(date: string | null) {
	return useQuery(dayTransactionsOptions(date));
}
