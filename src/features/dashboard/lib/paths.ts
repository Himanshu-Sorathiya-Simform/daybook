import type { Month } from "@/lib/budgets/months";

/** One month of the Dashboard (F08 section 11). */
export function dashboardPath(month: Month): string {
	return `/api/dashboard?month=${month}`;
}

/** The user's saved views, and their write (F08 section 11). */
export const LAYOUT_PATH = "/api/layout";

/** The rows the day popover lists (BR-F08-31). */
export const DAY_ROWS = 4;

/**
 * A day's Transactions for its popover (BR-F08-31): F03's list for that one day, with no
 * grouping parameter, so the default day group's totals come with it. The list's group totals
 * cover the whole filter whatever the page size (BR-F03-56), so the popover's In and Out stay
 * exact while it lists only the first `DAY_ROWS` rows. No amount is filtered, so no currency
 * is needed.
 */
export function dayPath(date: string): string {
	const day = encodeURIComponent(date);
	return `/api/transactions?from=${day}&to=${day}&limit=${DAY_ROWS}`;
}
