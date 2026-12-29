/** The page's own words (BR-F06-22, BR-F06-45, F06 section 6). */
export const PAGE_TEXT = {
	title: "Goals",
	loading: "Loading Goals",
	loadFailed: "Goals could not be loaded.",
	loadFailedBody: "Check your connection, then try again. Your Goals are safe.",
	retry: "Retry",
	emptyTitle: "No Goals yet.",
	emptyBody: "Save toward a trip, a car or an emergency fund.",
	noActive: "No active Goals.",
	noActiveBody: "Reopen one below, or start a new one.",
} as const;

/** The list's own words (BR-F06-22). */
export const LIST_TEXT = {
	active: "Active",
	completed: "Completed",
	archived: "Archived",
	locked: "Locked",
	newestFirst: "Newest first",
} as const;

/** The summary's fixed words (BR-F06-22). */
export const SUMMARY_TEXT = {
	saved: "Saved in Goals",
	everything: "Everything you've saved",
	inGoals: "In Goals",
	unallocated: "Unallocated",
	overAllocated: "More is set aside in Goals than you've saved.",
} as const;
