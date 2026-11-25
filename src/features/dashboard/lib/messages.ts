/** The page's own words (BR-F08-01, BR-F08-19, BR-F08-32, BR-F08-33, section 6). */
export const PAGE_TEXT = {
	title: "Dashboard",
	gridLabel: "Choose a month",
	gridCaption:
		"Months before your first Transaction and future months can't be chosen.",
	thisMonth: "This month",
	retry: "Retry",
	loading: "Loading the Dashboard",
	welcomeTitle: "Welcome to Daybook",
	welcomeBody: "Add your first Transaction to see your month take shape.",
	addTransaction: "Add Transaction",
	income: "Income",
	netSavings: "Net savings",
	savingsRate: "Savings rate",
	netSavingsWent: "Where net savings went",
	toGoals: "To Goals",
	unallocated: "Unallocated",
	budgetsThisMonth: "Budgets this month",
	belowZero: "Net savings is below zero, so nothing is unallocated yet.",
	stripLabel: "Daily spending",
	previousDay: "Previous day",
	nextDay: "Next day",
	closeDay: "Close",
	stripView: "Strip view",
	daily: "Daily",
	pace: "Pace",
} as const;

/** "Spent in November 2026 · to date" (BR-F08-07): `month` is the month control's label. */
export const spentIn = (month: string) => `Spent in ${month}`;

/** A day's bar (BR-F08-30): "9 Oct: −₹1,500.00", or "9 Oct: nothing" for a day with no Out.
 * `day` is "9 Oct", `amount` the whole figure. */
export const dayBarName = (day: string, amount: string | null) =>
	`${day}: ${amount ?? "nothing"}`;

/** The popover's link (BR-F08-31): "Open 9 Oct in Transactions". */
export const openDayIn = (day: string) => `Open ${day} in Transactions`;

/** How the figure on a spent link reads to a screen reader: the amount, then where it goes. */
export const linkedFigure = (amount: string) => `${amount}, open these Transactions`;
