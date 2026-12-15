/**
 * The Budgets widget's layout classes, in one place so the widget and its loading skeleton are
 * drawn the same way and cannot drift apart (section 6): when the figures arrive, nothing moves.
 */

/** The bars, the total and the Not budgeted line, one above the next. */
export const BUDGETS_COLUMN = "flex flex-col gap-4.5";

/** The list of bars. */
export const BUDGET_LIST = "flex flex-col gap-4.5";

/** One bar's content: its category and headline, the track and the figures. The widget makes
 * the row a link and adds its hover and focus. */
export const BUDGET_ROW = "-mx-2 flex flex-col gap-2 px-2 py-1";

/** A bar's first line: the category on the left and the headline on the right. */
export const BUDGET_HEAD = "flex items-center gap-2.5";

/** The total under the bars. */
export const BUDGET_TOTAL =
	"border-line-strong text-body flex items-start gap-2.5 border-t pt-3";

/** The Not budgeted line, pulled up against the total. */
export const BUDGET_NOT_BUDGETED =
	"text-label -mt-1.5 flex flex-wrap items-baseline gap-x-3";
