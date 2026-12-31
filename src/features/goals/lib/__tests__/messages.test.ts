import { describe, expect, test } from "vitest";

import * as text from "../messages";

/** The page's words, one by one: what the user reads is written here a second time, so a change
 * to one is a choice. */
describe("the page (F06 section 6)", () => {
	test("its states and its header", () => {
		expect(text.PAGE_TEXT).toEqual({
			title: "Goals",
			loading: "Loading Goals",
			loadFailed: "Goals could not be loaded.",
			loadFailedBody:
				"Check your connection, then try again. Your Goals are safe.",
			retry: "Retry",
			emptyTitle: "No Goals yet.",
			emptyBody: "Save toward a trip, a car or an emergency fund.",
			noActive: "No active Goals.",
			noActiveBody: "Reopen one below, or start a new one.",
			add: "New Goal",
			viewLabel: "Show Goals as",
			viewNames: { list: "List", timeline: "Timeline" },
		});
	});

	test("the list, the summary and the Timeline's key", () => {
		expect(text.LIST_TEXT).toEqual({
			active: "Active",
			completed: "Completed",
			archived: "Archived",
			locked: "Locked",
			newestFirst: "Newest first",
		});
		expect(text.SUMMARY_TEXT).toEqual({
			saved: "Saved in Goals",
			everything: "Everything you've saved",
			inGoals: "In Goals",
			unallocated: "Unallocated",
			shareOut: "Share it out",
			overAllocated: "More is set aside in Goals than you've saved.",
		});
		expect(text.TIMELINE_KEY).toEqual([
			"Bar: saving so far",
			"Dots: at your pace",
			"Mark: your date",
			"Line: today",
		]);
	});

	test("the panel and its chart", () => {
		expect(text.PANEL_TEXT).toEqual({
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
			selectHint:
				"Select a Goal to see its progress. Up and down arrows move.",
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
		});
		expect(text.CHART_TEXT).toEqual({
			soFar: "So far",
			ended: "How it went",
			today: "Today",
			viewAsTable: "View as table",
			viewAsChart: "View as chart",
			caption: "Progress by month",
			columns: ["Month", "Added", "Taken out", "Total"],
			none: "Nothing added yet. Your progress shows here after the first amount.",
			loading: "Loading progress",
			failed: "Progress could not be loaded.",
			retry: "Retry",
		});
		expect(text.PLAN_ACTIONS).toEqual({
			setDate: "Set a date",
			changeDate: "Change the date or target",
			newDate: "Choose a new date",
			chooseGoals: "Choose Goals",
		});
	});
});

describe("the dialogs", () => {
	test("New Goal and Edit (BR-F06-27)", () => {
		expect(text.FORM_TEXT).toEqual({
			addTitle: "New Goal",
			editTitle: expect.any(Function) as unknown,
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
			amountShort: "By amount",
			reachBy: "Reach it by",
			monthly: "I can save each month",
			opening: "Already saved some?",
		});
		expect(text.FORM_TEXT.editTitle("Car")).toBe("Edit Car");
	});

	test("the three that move money (BR-F06-24 to BR-F06-26)", () => {
		expect(text.MONEY_TEXT).toEqual({
			amount: "Amount",
			whatChanges: "What changes",
			becomes: "becomes",
			noChange: "no change",
			loading: "Loading",
			unallocated: "Unallocated savings",
		});
		expect(text.ADD_TEXT).toEqual({
			title: expect.any(Function) as unknown,
			quick: "Quick amounts",
			more: "Change date or add a note",
			date: "Date",
			note: "Note",
			reached: "Target reached",
		});
		expect(text.ADD_TEXT.title("Car")).toBe("Add money to Car");
		expect(text.TAKE_OUT_TEXT).toEqual({
			title: expect.any(Function) as unknown,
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
		});
		expect(text.TAKE_OUT_TEXT.title("Car")).toBe("Take money out of Car");
		expect(text.SHARE_TEXT).toEqual({
			title: "Share out your savings",
			now: "Unallocated now",
			amountFor: expect.any(Function) as unknown,
			going: "Going to Goals",
			left: "Left unallocated",
			clear: "Clear amounts",
			over: "This is more than your unallocated savings. You can still save it.",
		});
		expect(text.SHARE_TEXT.amountFor("Car")).toBe("Amount for Car");
	});

	test("Complete and Archive (BR-F06-28)", () => {
		const { ENDING_TEXT: ending } = text;
		expect(ending).toMatchObject({
			notNow: "Not now",
			complete: "Mark as completed",
			keep: "Keep it here until I spend it",
			leaveNote: "It stays set aside, and doesn't show as money you can use.",
			spent: "I've spent it",
			spentNote: "Adds the expense and empties the Goal.",
			archiveSpent: "I spent it",
			archiveSpentNote: "Also adds the expense.",
			unallocated: "Return it to my unallocated savings",
			unallocatedNote: "It stays yours to spend or save.",
			anotherGoal: "Move it to another Goal",
		});
		expect(ending.completeTitle("Car")).toBe("Car reached its target");
		expect(ending.archiveTitle("Car")).toBe("Archive Car?");
		expect(ending.keepGoal("Car")).toBe("Keep Car");
		expect(ending.archive("Car")).toBe("Archive Car");
		expect(ending.keepNote("Car")).toBe(
			"Car moves to Completed. You can still take the money out from there.",
		);
		expect(ending.leave("Car")).toBe("Leave it in Car");
		expect(ending.toGoal("Car")).toBe("Move it to Car");
	});

	test("Delete (BR-F06-19, BR-F06-20)", () => {
		expect(text.DELETE_TEXT).toMatchObject({
			noRows: "It has no Transactions, so nothing else changes.",
			noUndo: "This can't be undone.",
			unchanged: "Income and spending don't change.",
			history: "To keep the history,",
			archiveInstead: "archive it instead",
			failed: "The Goal could not be deleted. Check your connection and try again.",
			toGoals: "To Goals",
		});
		expect(text.DELETE_TEXT.title("Car")).toBe("Delete Car?");
		expect(text.DELETE_TEXT.keep("Car")).toBe("Keep Car");
	});

	test("making room, and choosing what stays editable (BR-F06-30, BR-F06-40)", () => {
		expect(text.LIMIT_TEXT).toEqual({
			reached: "Reached its target",
			nothingAdded: "Nothing added yet",
			complete: "Complete",
			archive: "Archive",
		});
		expect(text.CHOOSE_TEXT).toEqual({
			choose: "Choose",
			change: "Change",
			intro: "Nothing is deleted. The others stay visible but can't change, and you can still archive them and get their money back.",
			editable: "Stays editable",
			locked: "Locked",
			notNow: "Not now",
			save: "Save choice",
			failed: "Your choice could not be saved. Check your connection and try again.",
		});
	});

	test("a write that failed (BR-F06-29, BR-F06-31)", () => {
		expect(text.WRITE_TEXT).toEqual({
			failed: "The Goal could not be saved. Check your connection and try again. Your changes are still here.",
			earlierSaved:
				"Your earlier try was saved. Check the amounts, and save again only if you want this as well.",
			undoFailed:
				"The Goal could not be saved. Check your connection and try again.",
			undoChanged:
				"This was changed on another device, so it can't be undone.",
		});
	});
});
