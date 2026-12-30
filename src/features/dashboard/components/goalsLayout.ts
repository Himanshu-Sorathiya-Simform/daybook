/**
 * The Goals widget's layout classes, in one place so the widget and its loading skeleton are drawn
 * the same way and cannot drift apart (section 6): when the figures arrive, nothing moves.
 */

/** The list of Goals, close enough that 3 fit the reserved height at the default width. */
export const GOAL_LIST = "flex flex-col gap-1";

/** One Goal: its icon, and beside it its lines. The widget makes the row a link and adds its
 * hover and focus. */
export const GOAL_ROW = "-mx-2 flex gap-3 px-2 py-1";

/** The name and percent, the bar and the figures, one above the next. */
export const GOAL_LINES = "flex min-w-0 flex-1 flex-col gap-1";

/** The first line: the name on the left and the percent on the right. */
export const GOAL_HEAD = "flex items-baseline gap-2.5";
