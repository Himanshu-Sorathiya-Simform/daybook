/** Where the device remembers List or Timeline (BR-F06-22). */
export const VIEW_KEY = "daybook.goals.view";

/** The cookie that gives the server the remembered view (D-629, D-689). It is kept at logout,
 * outside the `daybook.` prefix of the session cookies. */
export const VIEW_COOKIE = "daybook_view_goals";

/** The views the switch offers, List first, which is also the default. */
export const GOAL_VIEWS = ["list", "timeline"] as const;

export type GoalsView = (typeof GOAL_VIEWS)[number];

/** The view that shows: a remembered Timeline is the List below 768 px, where the switch is not
 * offered (D-689). */
export const shownView = (view: GoalsView, isWide: boolean): GoalsView =>
	isWide ? view : "list";
