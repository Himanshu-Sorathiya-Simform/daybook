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

/** The widgets' own words (BR-F08-09 to BR-F08-16, BR-F08-34, section 8). The ones that name a
 * month are functions, so the widgets and their tests write the same words. */
export const WIDGET_TEXT = {
	viewAll: "View all",
	viewAsTable: "View as table",
	viewAsChart: "View as chart",
	subscriptions: "Subscriptions",
	addBudget: "Add a Budget",
	totalBudgeted: "Total budgeted",
	noGoals: "No Goals yet.",
	locked: "Locked",
	noInvestments: "No investments yet.",
	simulated: "Simulated",
	total: "Total",
	category: "Category",
	spent: "Spent",
	share: "Share",
	month: "Month",
	income: "Income",
	spending: "Spending",
	heatmapFeature: "See every day of spending on a calendar heat map.",
	heatmapFrom: "analytics.heatmap.view",
	incomeChartLabel:
		"Income and spending for the last 12 months. View as table for figures.",
} as const;

/** What a widget, or the summary, says when its month could not be shown (BR-F08-33, D-656):
 * the headline is "This could not be loaded." with a line of what to do, and without a
 * connection and with nothing saved it says so instead, since pressing Retry would not help. */
export const FAILURE_TEXT = {
	failedBody: "Check your connection and try again.",
	offlineTitle: "You're offline.",
	offlineBody:
		"This month isn't saved on this device. It loads when you're back online.",
} as const;

/** "No Budgets for October 2026." (BR-F08-09). */
export const noBudgetsFor = (month: string) => `No Budgets for ${month}.`;

/** "No spending in October 2026." (section 13). */
export const noSpendingIn = (month: string) => `No spending in ${month}.`;

/** "No Transactions in October 2026." (BR-F08-16). */
export const noTransactionsIn = (month: string) => `No Transactions in ${month}.`;

/** The table's name for a screen reader. */
export const categoryTableCaption = (month: string) =>
	`Spending by category, ${month}`;
export const incomeTableCaption = "Income and spending, the last 12 months";

/** The view pills and Customize mode's words (BR-F08-25, BR-F08-27, BR-F08-28). The ones that
 * name a widget or a view are functions, so the page and its tests write the same words. */
export const VIEW_TEXT = {
	viewsLabel: "Dashboard views",
	customize: "Customize",
	newView: "New view",
	cancel: "Cancel",
	hint: "Move with the arrows, size with ⅓ ½ ⅔ Full, hide with ×.",
	leave: "Done keeps your changes. Cancel discards them.",
	rename: "Rename",
	renameTitle: "Rename view",
	delete: "Delete",
	deleteConfirm: "Delete view",
	reset: "Reset to default",
	resetConfirm: "Reset",
	done: "Done",
	toolbar: "Layout",
} as const;

/** "Editing “Budget watch”" (BR-F08-25). */
export const editingName = (name: string) => `Editing “${name}”`;

/** A hidden widget's chip, "+ Budgets", which shows it again (BR-F08-25). */
export const addChip = (title: string) => `+ ${title}`;

/** The toolbar's buttons (BR-F08-25): "Budgets size ½", "Move Budgets earlier", "Move Budgets
 * later", "Hide Budgets". */
export const sizeButton = (title: string, size: string) => `${title} size ${size}`;
export const moveEarlier = (title: string) => `Move ${title} earlier`;
export const moveLater = (title: string) => `Move ${title} later`;
export const hideButton = (title: string) => `Hide ${title}`;
export const toolbarLabel = (title: string) => `${title} layout`;
