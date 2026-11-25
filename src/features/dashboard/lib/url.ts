import { firstDayOf, type Month } from "@/lib/budgets/months";
import { parseDashboardMonth } from "@/lib/dashboard/schemas";

/** The page's path, which links to the Dashboard open (BR-F08-01). */
export const DASHBOARD_PAGE = "/dashboard";

/**
 * The month a Dashboard link shows (BR-F08-01): its `month`, as `YYYY-MM` from 2000-01 to the
 * current month, else the current month. The rule is `GET /api/dashboard`'s own
 * (`parseDashboardMonth`), so the month the page asks for is always one the API answers, and,
 * like the API, an empty `month` counts as absent (D-458). A `month` that is repeated, malformed,
 * in the future or before 2000-01 is `invalid`, for the page to drop with the FIL-5 notice. A
 * month before the first Transaction is valid and shows zero figures (D-645). The server render
 * and the browser read a link the same way, so they always show the same month.
 */
export function readDashboardMonth(
	params: URLSearchParams,
	current: Month,
): { month: Month; invalid: boolean } {
	const values = params.getAll("month");
	if (values.length > 1) return { month: current, invalid: true };
	const [value] = values;
	if (value === undefined || value === "")
		return { month: current, invalid: false };
	// `parseDashboardMonth` reads only the month of the date it is given.
	const parsed = parseDashboardMonth(value, firstDayOf(current));
	return parsed.ok ?
			{ month: parsed.month, invalid: false }
		:	{ month: current, invalid: true };
}

/** The page's link for `month`: the current month is the page with no `month`, so a link to it
 * keeps meaning "now". */
export function dashboardHref(month: Month, current: Month): string {
	return month === current ? DASHBOARD_PAGE : `${DASHBOARD_PAGE}?month=${month}`;
}
