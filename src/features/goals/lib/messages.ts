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
	viewLabel: "Show Goals as",
	viewNames: { list: "List", timeline: "Timeline" },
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

/** The panel's own words (BR-F06-23). */
export const PANEL_TEXT = {
	/** The panel's name for screen readers. */
	label: "Goal",
	close: "Close details",
	kinds: {
		active: "Goal",
		completed: "Completed Goal",
		archived: "Archived Goal",
	},
	inItNow: "in it now",
	overviewTitle: "Your Goals",
	overviewSubtitle: "Each month",
	howTitle: "How Goals work",
	how: [
		"Adding money to a Goal sets it aside. It isn't spending, so your savings stay the same.",
		'When you spend from a Goal, choose "I spent it" so the money counts once.',
		"Money you haven't set aside is your unallocated savings.",
	],
	selectHint: "Select a Goal to see its progress. Up and down arrows move.",
	keysHint: "Esc to close",
	moneyTitle: "Money in and out",
	moneyLoading: "Loading money in and out",
	added: "Added",
	takenOut: "Taken out",
} as const;

/** The progress chart's own words (BR-F06-38). */
export const CHART_TEXT = {
	soFar: "So far",
	ended: "How it went",
	today: "Today",
	viewAsTable: "View as table",
	viewAsChart: "View as chart",
	/** The table's name for screen readers. */
	caption: "Progress by month",
	columns: ["Month", "Added", "Taken out", "Total"],
	none: "Nothing added yet. Your progress shows here after the first amount.",
	loading: "Loading progress",
	failed: "Progress could not be loaded.",
	retry: "Retry",
} as const;

/** The key under the Timeline (BR-F06-37). */
export const TIMELINE_KEY = [
	"Bar: saving so far",
	"Dots: at your pace",
	"Mark: your date",
	"Line: today",
] as const;
