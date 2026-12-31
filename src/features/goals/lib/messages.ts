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
	add: "New Goal",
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
	shareOut: "Share it out",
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
	add: "Add money",
	takeOut: "Take money out",
	edit: "Edit",
	archive: "Archive",
	reopen: "Reopen",
	delete: "Delete",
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

/** The Goal form's own words (BR-F06-27). */
export const FORM_TEXT = {
	addTitle: "New Goal",
	editTitle: (name: string) => `Edit ${name}`,
	create: "Create Goal",
	save: "Save changes",
	cancel: "Cancel",
	offline: "You are offline. Connect to save.",
	newName: "What are you saving for?",
	name: "Name",
	namePlaceholder: "Vacation, car, emergency fund…",
	suggested: "Icon and color are suggested from the name.",
	changeLook: "Change icon and color",
	icon: "Icon",
	color: "Color",
	target: "Target",
	plan: "How do you want to plan it?",
	plans: {
		date: "By a date",
		amount: "By a monthly amount",
		none: "No plan",
	},
	/** On phones, where the longer name does not fit. */
	amountShort: "By amount",
	reachBy: "Reach it by",
	monthly: "I can save each month",
	opening: "Already saved some?",
} as const;

/** The words Add money, Take money out and Share out have in common (BR-F06-24 to BR-F06-26). */
export const MONEY_TEXT = {
	amount: "Amount",
	whatChanges: "What changes",
	/** Read out in place of the arrow between two figures. */
	becomes: "becomes",
	noChange: "no change",
	loading: "Loading",
	unallocated: "Unallocated savings",
} as const;

/** Add money's own words (BR-F06-24). */
export const ADD_TEXT = {
	title: (name: string) => `Add money to ${name}`,
	quick: "Quick amounts",
	more: "Change date or add a note",
	date: "Date",
	note: "Note",
	reached: "Target reached",
} as const;

/** Take money out's own words (BR-F06-25). */
export const TAKE_OUT_TEXT = {
	title: (name: string) => `Take money out of ${name}`,
	all: "Take all of it",
	where: "Where is it going?",
	unallocated: "Back to my unallocated savings",
	unallocatedNote:
		"It stays yours to spend or save. It isn't counted as spending.",
	expense: "I spent it",
	expenseNote: "Also adds the expense, so you enter it once.",
	anotherGoal: "To another Goal",
	goalNote: "Moves it in one step.",
	whichGoal: "Which Goal",
} as const;

/** What Complete and Archive say (BR-F06-28). */
export const ENDING_TEXT = {
	completeTitle: (name: string) => `${name} reached its target`,
	archiveTitle: (name: string) => `Archive ${name}?`,
	notNow: "Not now",
	keepGoal: (name: string) => `Keep ${name}`,
	complete: "Mark as completed",
	archive: (name: string) => `Archive ${name}`,
	keep: "Keep it here until I spend it",
	keepNote: (name: string) =>
		`${name} moves to Completed. You can still take the money out from there.`,
	leave: (name: string) => `Leave it in ${name}`,
	leaveNote: "It stays set aside, and doesn't show as money you can use.",
	spent: "I've spent it",
	spentNote: "Adds the expense and empties the Goal.",
	archiveSpent: "I spent it",
	archiveSpentNote: "Also adds the expense.",
	unallocated: "Return it to my unallocated savings",
	unallocatedNote: "It stays yours to spend or save.",
	anotherGoal: "Move it to another Goal",
	toGoal: (name: string) => `Move it to ${name}`,
} as const;

/** What Delete says (BR-F06-19, BR-F06-20). */
export const DELETE_TEXT = {
	title: (name: string) => `Delete ${name}?`,
	keep: (name: string) => `Keep ${name}`,
	noRows: "It has no Transactions, so nothing else changes.",
	noUndo: "This can't be undone.",
	unchanged: "Income and spending don't change.",
	history: "To keep the history,",
	archiveInstead: "archive it instead",
	failed: "The Goal could not be deleted. Check your connection and try again.",
	/** The label of the months' line while they are not known yet. */
	toGoals: "To Goals",
} as const;

/** What the limit popover's rows say (BR-F06-30). */
export const LIMIT_TEXT = {
	reached: "Reached its target",
	nothingAdded: "Nothing added yet",
	complete: "Complete",
	archive: "Archive",
} as const;

/** What the lapse banner or notice offers, and the dialog it opens (BR-F06-15, BR-F06-40). */
export const CHOOSE_TEXT = {
	choose: "Choose",
	change: "Change",
	intro: "Nothing is deleted. The others stay visible but can't change, and you can still archive them and get their money back.",
	editable: "Stays editable",
	locked: "Locked",
	notNow: "Not now",
	save: "Save choice",
	failed: "Your choice could not be saved. Check your connection and try again.",
} as const;

/** Share out's own words (BR-F06-26). */
export const SHARE_TEXT = {
	title: "Share out your savings",
	now: "Unallocated now",
	amountFor: (name: string) => `Amount for ${name}`,
	going: "Going to Goals",
	left: "Left unallocated",
	clear: "Clear amounts",
	over: "This is more than your unallocated savings. You can still save it.",
} as const;

/** What a write that failed says (BR-F06-29, BR-F06-31). */
export const WRITE_TEXT = {
	failed: "The Goal could not be saved. Check your connection and try again. Your changes are still here.",
	/** An earlier press got through without an answer, and its values were changed since (D-708). */
	earlierSaved:
		"Your earlier try was saved. Check the amounts, and save again only if you want this as well.",
	undoFailed: "The Goal could not be saved. Check your connection and try again.",
	undoChanged: "This was changed on another device, so it can't be undone.",
} as const;

/** What the buttons beside a Goal's plan say (BR-F06-23, step 6; BR-F06-14 for a locked one). */
export const PLAN_ACTIONS = {
	setDate: "Set a date",
	changeDate: "Change the date or target",
	newDate: "Choose a new date",
	chooseGoals: "Choose Goals",
} as const;
