import { SUBSCRIPTION_MESSAGES } from "@/lib/subscriptions/messages";
import { TRANSACTION_MESSAGES } from "@/lib/transactions/schemas";

import { type EndedState, type GoalState, MAX_ITEMS } from "./model";

/** F06 section 8's messages, and the API-only ones a client sees only when it breaks a rule.
 * Those that name a Goal or an amount are functions below, so the server and the page write the
 * same words. An amount arrives as text, in the profile's currency and number format. */
export const GOAL_MESSAGES = {
	nameRequired: "Name your Goal, like Vacation.",
	nameTooLong: "Use 60 characters or fewer.",
	targetDatePast: "Choose a date after today.",
	targetDateTooFar: "Choose a date within 30 years.",
	monthlyTooSmall: "That would take over 30 years. Try a larger amount.",
	icon: "Choose an icon.",
	color: "Choose a color.",
	openingOverTarget: "Enter no more than the target.",
	sameGoal: "Choose another Goal.",
	demoGoalsOnly: "Demo Transactions can only move between demo Goals.",
	noMoneyToMove: "There is no money to move.",
	shareEmpty: "Choose at least one Goal.",
	shareTooMany: `Choose at most ${MAX_ITEMS} Goals.`,
	shareGoalTwice: "Each Goal can be used once.",
	idsDiffer: "Each Transaction needs its own id.",
	nothingToChoose: "Every Goal is editable, so there's nothing to choose.",
	cannotUndo: "This change can't be undone any more.",
	conflict: "This Goal was changed on another device.",
	notFound: "This Goal was deleted on another device.",
	changeTooOld: SUBSCRIPTION_MESSAGES.changeTooOld,
	changeInFuture: SUBSCRIPTION_MESSAGES.changeInFuture,
	// Only a client that breaks a rule sees these.
	state: "Send active, completed or archived.",
	stateAlone: "Send a state change on its own.",
	moneyKind: 'Send "keep" or "take-out".',
	toKind: 'Send "unallocated", "expense" or "goal".',
	boolean: "Send true or false.",
	count: "Send how many Transactions the Goal has.",
	countAlone: "Send this with withTransactions.",
	version: "Send the version as a whole number from 1.",
	list: "Send a list.",
	undoTooMany: `Send at most ${MAX_ITEMS} Transactions.`,
	nothingToUndo: "Send what to undo.",
	previous: "Send the earlier values, the earlier state or null.",
	createUndoRows: "Send only the opening amount.",
	currencyWithAmount: TRANSACTION_MESSAGES.currencyWithAmount,
	nothingToChange: TRANSACTION_MESSAGES.nothingToChange,
	createdAtFixed: TRANSACTION_MESSAGES.createdAtFixed,
	createdAtInFuture: TRANSACTION_MESSAGES.createdAtInFuture,
	idInFuture: TRANSACTION_MESSAGES.idInFuture,
	systemField: TRANSACTION_MESSAGES.systemField,
} as const;

/** "1 Goal", "3 Goals". */
export const goalsText = (count: number) =>
	count === 1 ? "1 Goal" : `${count} Goals`;

/** "1 Transaction", "3 Transactions". */
export const transactionsText = (count: number) =>
	count === 1 ? "1 Transaction" : `${count} Transactions`;

/** What a locked Goal can be chosen as, by how many may stay editable: "your editable Goal", "one
 * of your 3 editable Goals", or "one of your editable Goals" without a limit. */
export function editableChoice(limit: number | null): string {
	if (limit === null) return "one of your editable Goals";
	if (limit === 1) return "your editable Goal";
	return `one of your ${limit} editable Goals`;
}

/** "Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals." (BR-F06-14) */
export function lockedMessage(name: string, limit: number): string {
	return `${name} is locked. Upgrade, or choose it as ${editableChoice(limit)}.`;
}

/** "Vacation is completed. Reopen it to add money." */
export function addToEndedMessage(name: string, state: EndedState): string {
	return `${name} is ${state}. Reopen it to add money.`;
}

/** "Vacation is completed, so its Transactions can't be changed." (F03 section 8) */
export function rowsFixedMessage(name: string, state: EndedState): string {
	return `${name} is ${state}, so its Transactions can't be changed.`;
}

/** "Reopen Vacation to change it." */
export function reopenToEditMessage(name: string): string {
	return `Reopen ${name} to change it.`;
}

/** "Vacation is already archived." */
export function alreadyInStateMessage(name: string, state: GoalState): string {
	return `${name} is already ${state}.`;
}

/** "Reopen Vacation first.", for a change from completed to archived or back. */
export function reopenFirstMessage(name: string): string {
	return `Reopen ${name} first.`;
}

/** "Vacation is below its target again." (`goal_not_reached`) */
export function belowTargetMessage(name: string): string {
	return `${name} is below its target again.`;
}

/** "You can take out at most ₹5,000.00 from Vacation." */
export function takeOutLimitMessage(name: string, amount: string): string {
	return `You can take out at most ${amount} from ${name}.`;
}

/** "This would take Vacation below zero. Change or remove a withdrawal first." (F03 section 8) */
export function belowZeroMessage(name: string): string {
	return `This would take ${name} below zero. Change or remove a withdrawal first.`;
}

/** "Vacation now has ₹6,000.00 in it. Check the amount and try again." (BR-F06-43) */
export function staleMoneyMessage(name: string, amount: string): string {
	return `${name} now has ${amount} in it. Check the amount and try again.`;
}

/** "Free includes 3 active Goals", as the limit popover's title has it (BR-F06-30). */
export function freeIncludesText(limit: number): string {
	const active = limit === 1 ? "1 active Goal" : `${limit} active Goals`;
	return `Free includes ${active}`;
}

/** "Free includes 3 active Goals. Complete or archive one, or upgrade for unlimited Goals." */
export function goalLimitMessage(limit: number): string {
	return `${freeIncludesText(limit)}. Complete or archive one, or upgrade for unlimited Goals.`;
}

/** "Choose exactly 3 Goals." (BR-F06-13) */
export function chooseExactlyMessage(limit: number): string {
	return `Choose exactly ${goalsText(limit)}.`;
}

/** "2 Goals are locked.", the notice after a choice (BR-F06-15). */
export function goalsLockedText(count: number): string {
	return `${goalsText(count)} ${count === 1 ? "is" : "are"} locked.`;
}

/** "Premium ended, so 2 Goals are locked. Choose which 3 stay editable." (BR-F06-15) */
export function lapseText(lockedCount: number, limit: number): string {
	const choice = limit === 1 ? "one stays" : `${limit} stay`;
	return `Premium ended, so ${goalsLockedText(lockedCount)} Choose which ${choice} editable.`;
}

/** "Vacation has 3 Transactions. Archive it to keep them, or delete it with its Transactions.",
 * or, when the last of them has gone since the dialog named them, that it has none (D-692). */
export function hasTransactionsMessage(name: string, count: number): string {
	if (count === 0) return `${name} has no Transactions now. Check and try again.`;
	return `${name} has ${transactionsText(count)}. Archive it to keep them, or delete it with its Transactions.`;
}

/** "Vacation has other Transactions now, so it can't be undone. Delete it instead." */
export function createUndoBlockedMessage(name: string): string {
	return `${name} has other Transactions now, so it can't be undone. Delete it instead.`;
}
