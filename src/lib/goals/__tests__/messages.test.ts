// @vitest-environment node
import { expect, test } from "vitest";

import {
	addToEndedMessage,
	alreadyInStateMessage,
	belowTargetMessage,
	chooseExactlyMessage,
	belowZeroMessage,
	createUndoBlockedMessage,
	editableChoice,
	GOAL_MESSAGES,
	freeIncludesText,
	goalLimitMessage,
	goalsLockedText,
	goalsText,
	hasTransactionsMessage,
	transactionsText,
	lapseText,
	lockedMessage,
	reopenFirstMessage,
	reopenToEditMessage,
	rowsFixedMessage,
	staleMoneyMessage,
	takeOutLimitMessage,
} from "../messages";

// F06 section 8, word for word.
test.each([
	[GOAL_MESSAGES.nameRequired, "Name your Goal, like Vacation."],
	[GOAL_MESSAGES.nameTooLong, "Use 60 characters or fewer."],
	[GOAL_MESSAGES.targetDatePast, "Choose a date after today."],
	[GOAL_MESSAGES.targetDateTooFar, "Choose a date within 30 years."],
	[
		GOAL_MESSAGES.monthlyTooSmall,
		"That would take over 30 years. Try a larger amount.",
	],
	[GOAL_MESSAGES.icon, "Choose an icon."],
	[GOAL_MESSAGES.color, "Choose a color."],
	[GOAL_MESSAGES.openingOverTarget, "Enter no more than the target."],
	[GOAL_MESSAGES.sameGoal, "Choose another Goal."],
	[
		GOAL_MESSAGES.demoGoalsOnly,
		"Demo Transactions can only move between demo Goals.",
	],
	[
		belowZeroMessage("Vacation"),
		"This would take Vacation below zero. Change or remove a withdrawal first.",
	],
	[GOAL_MESSAGES.noMoneyToMove, "There is no money to move."],
	[GOAL_MESSAGES.shareEmpty, "Choose at least one Goal."],
	[GOAL_MESSAGES.shareTooMany, "Choose at most 50 Goals."],
	[GOAL_MESSAGES.shareGoalTwice, "Each Goal can be used once."],
	[GOAL_MESSAGES.idsDiffer, "Each Transaction needs its own id."],
	[
		GOAL_MESSAGES.nothingToChoose,
		"Every Goal is editable, so there's nothing to choose.",
	],
	[GOAL_MESSAGES.cannotUndo, "This change can't be undone any more."],
	[GOAL_MESSAGES.conflict, "This Goal was changed on another device."],
	[GOAL_MESSAGES.notFound, "This Goal was deleted on another device."],
	[
		GOAL_MESSAGES.changeTooOld,
		"This change is too old to apply. Discard it and make it again.",
	],
	[GOAL_MESSAGES.changeInFuture, "The change time can't be in the future."],
	[
		takeOutLimitMessage("Vacation", "₹5,000.00"),
		"You can take out at most ₹5,000.00 from Vacation.",
	],
	[
		staleMoneyMessage("Vacation", "₹6,000.00"),
		"Vacation now has ₹6,000.00 in it. Check the amount and try again.",
	],
	[
		goalLimitMessage(3),
		"Free includes 3 active Goals. Complete or archive one, or upgrade for unlimited Goals.",
	],
	[
		goalLimitMessage(1),
		"Free includes 1 active Goal. Complete or archive one, or upgrade for unlimited Goals.",
	],
	[belowTargetMessage("Vacation"), "Vacation is below its target again."],
	[alreadyInStateMessage("Vacation", "archived"), "Vacation is already archived."],
	[reopenFirstMessage("Vacation"), "Reopen Vacation first."],
	[reopenToEditMessage("Vacation"), "Reopen Vacation to change it."],
	[
		addToEndedMessage("Vacation", "completed"),
		"Vacation is completed. Reopen it to add money.",
	],
	[
		rowsFixedMessage("Vacation", "archived"),
		"Vacation is archived, so its Transactions can't be changed.",
	],
	[
		lockedMessage("Vacation", 3),
		"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
	],
	[
		lockedMessage("Vacation", 1),
		"Vacation is locked. Upgrade, or choose it as your editable Goal.",
	],
	[editableChoice(null), "one of your editable Goals"],
	[editableChoice(1), "your editable Goal"],
	[editableChoice(3), "one of your 3 editable Goals"],
	[goalsText(0), "0 Goals"],
	[goalsText(1), "1 Goal"],
	[goalsText(3), "3 Goals"],
	[goalsLockedText(2), "2 Goals are locked."],
	[goalsLockedText(1), "1 Goal is locked."],
	[
		lapseText(2, 3),
		"Premium ended, so 2 Goals are locked. Choose which 3 stay editable.",
	],
	[
		lapseText(1, 3),
		"Premium ended, so 1 Goal is locked. Choose which 3 stay editable.",
	],
	[
		lapseText(4, 1),
		"Premium ended, so 4 Goals are locked. Choose which one stays editable.",
	],
	[chooseExactlyMessage(3), "Choose exactly 3 Goals."],
	[chooseExactlyMessage(1), "Choose exactly 1 Goal."],
	[
		hasTransactionsMessage("Vacation", 3),
		"Vacation has 3 Transactions. Archive it to keep them, or delete it with its Transactions.",
	],
	// The dialog had named some, and they went elsewhere meanwhile.
	[
		hasTransactionsMessage("Vacation", 0),
		"Vacation has no Transactions now. Check and try again.",
	],
	[freeIncludesText(3), "Free includes 3 active Goals"],
	[freeIncludesText(1), "Free includes 1 active Goal"],
	[transactionsText(0), "0 Transactions"],
	[transactionsText(1), "1 Transaction"],
	[transactionsText(3), "3 Transactions"],
	[
		hasTransactionsMessage("Vacation", 1),
		"Vacation has 1 Transaction. Archive it to keep them, or delete it with its Transactions.",
	],
	[
		createUndoBlockedMessage("Vacation"),
		"Vacation has other Transactions now, so it can't be undone. Delete it instead.",
	],
])("%s", (written, expected) => {
	expect(written).toBe(expected);
});

test("what only a client that breaks a rule sees", () => {
	expect(GOAL_MESSAGES).toMatchObject({
		state: "Send active, completed or archived.",
		stateAlone: "Send a state change on its own.",
		moneyKind: 'Send "keep" or "take-out".',
		toKind: 'Send "unallocated", "expense" or "goal".',
		boolean: "Send true or false.",
		count: "Send how many Transactions the Goal has.",
		countAlone: "Send this with withTransactions.",
		version: "Send the version as a whole number from 1.",
		list: "Send a list.",
		undoTooMany: "Send at most 50 Transactions.",
		nothingToUndo: "Send what to undo.",
		previous: "Send the earlier values, the earlier state or null.",
		createUndoRows: "Send only the opening amount.",
	});
});
