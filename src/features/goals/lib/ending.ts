import type { ChoiceGroupOption } from "@/components/forms/ChoiceGroup";
import { moneyOf } from "@/lib/budgets/labels";
import { monthOf } from "@/lib/budgets/months";
import { formatMonth } from "@/lib/date-format";
import type { GoalItem, GoalSummary } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { EndedState } from "@/lib/goals/model";
import type { GoalStateInput } from "@/lib/goals/schemas";
import {
	destinationBody,
	type DestinationField,
	type DestinationKind,
	type DestinationValues,
	startDestination,
	targetOf,
} from "./destination";
import { ENDING_TEXT } from "./messages";
import { datedNow, type Effect, unallocatedEffect } from "./money";
import { placeUnder } from "./place";
import { canTakeAll } from "./take-out";

/** Complete's and Archive's logic: what happens to the money in the Goal (BR-F06-28). */

/** What each starts on (BR-F06-43): Complete keeps the money, Archive returns it. */
const START = {
	completed: "keep",
	archived: "unallocated",
} as const satisfies Record<EndedState, DestinationKind>;

export const startEnding = (
	to: EndedState,
	others: readonly GoalItem[],
): DestinationValues => ({ ...startDestination(others), to: START[to] });

/**
 * The values with the choice that holds now. The money is kept when there is none, or more than
 * one withdrawal can take (MON-5), and a move goes back to the start once no other Goal can take
 * it.
 */
export function endingValues(
	values: DestinationValues,
	to: EndedState,
	goal: Pick<GoalItem, "progressMinor">,
	others: readonly GoalItem[],
	f: GoalFormats,
): DestinationValues {
	if (!canTakeAll(goal, f)) return { ...values, to: "keep" };
	return values.to === "goal" && others.length === 0 ?
			{ ...values, to: START[to] }
		:	values;
}

/** The choices for the money, in each dialog's order and words. */
export function endingOptions(
	to: EndedState,
	goal: GoalItem,
	others: readonly GoalItem[],
	f: GoalFormats,
): ChoiceGroupOption[] {
	const isComplete = to === "completed";
	const keep = {
		value: "keep",
		label: isComplete ? ENDING_TEXT.keep : ENDING_TEXT.leave(goal.name),
		description:
			isComplete ? ENDING_TEXT.keepNote(goal.name) : ENDING_TEXT.leaveNote,
	};
	if (!canTakeAll(goal, f)) return [keep];
	const spent = {
		value: "expense",
		label: isComplete ? ENDING_TEXT.spent : ENDING_TEXT.archiveSpent,
		description:
			isComplete ? ENDING_TEXT.spentNote : ENDING_TEXT.archiveSpentNote,
	};
	const unallocated = {
		value: "unallocated",
		label: ENDING_TEXT.unallocated,
		...(isComplete ? { description: ENDING_TEXT.unallocatedNote } : {}),
	};
	const [only] = others;
	const move =
		only ?
			[
				{
					value: "goal",
					label:
						others.length === 1 ?
							ENDING_TEXT.toGoal(only.name)
						:	ENDING_TEXT.anotherGoal,
				},
			]
		:	[];
	return isComplete ?
			[keep, spent, unallocated, ...move]
		:	[unallocated, keep, spent, ...move];
}

/** The question over the choices: "What happens to the ₹30,000.00?", or "₹5,000.00 is still in
 * it". */
export function endingQuestion(
	to: EndedState,
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	f: GoalFormats,
): string {
	const amount = moneyOf(progressMinor, f);
	return to === "completed" ?
			`What happens to the ${amount}?`
		:	`${amount} is still in it`;
}

/** What Archive does: "Vacation moves to Archived and frees a place for another Goal. You can
 * reopen it later." The place is named only when there is a limit and one becomes free. */
export const archiveNote = (name: string, freesPlace: boolean): string =>
	`${name} moves to Archived${freesPlace ? " and frees a place for another Goal" : ""}. You can reopen it later.`;

/** What the button says: "Mark as completed", "Archive and return ₹5,000.00", "Archive and move
 * ₹5,000.00" or "Archive Vacation". */
export function endingLabel(
	to: EndedState,
	{ name, progressMinor }: Pick<GoalItem, "name" | "progressMinor">,
	kind: DestinationKind,
	f: GoalFormats,
): string {
	if (to === "completed") return ENDING_TEXT.complete;
	const amount = moneyOf(progressMinor, f);
	if (kind === "unallocated") return `Archive and return ${amount}`;
	return kind === "goal" ?
			`Archive and move ${amount}`
		:	ENDING_TEXT.archive(name);
}

/** What Archive changes, or `null` while the money stays in the Goal: what is unallocated, which
 * only grows when the money comes back to it, and this month's To Goals, which money moved to
 * another Goal leaves as it was. */
export function archiveEffects(
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	kind: DestinationKind,
	summary: Pick<GoalSummary, "unallocatedAllTimeMinor" | "toGoals">,
	f: GoalFormats,
): Effect[] | null {
	if (kind === "keep") return null;
	const { thisMonthMinor } = summary.toGoals;
	return [
		unallocatedEffect(
			summary.unallocatedAllTimeMinor,
			kind === "unallocated" ? progressMinor : 0,
			f,
		),
		{
			label: `To Goals in ${formatMonth(monthOf(f.today), f, "name")}`,
			before: moneyOf(thisMonthMinor, f),
			after: moneyOf(
				thisMonthMinor - (kind === "goal" ? 0 : progressMinor),
				f,
			),
		},
	];
}

/** What the user chose, as one text: the same for two presses that ask for the same thing. */
export function endingChoice(
	values: DestinationValues,
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	others: readonly GoalItem[],
): string {
	const { to, payee, category } = values;
	const own = {
		keep: null,
		unallocated: null,
		expense: [payee, category],
		goal: targetOf(values, others)?.id,
	}[to];
	return JSON.stringify([to, progressMinor, own]);
}

/** The request (BR-F06-43), dated now, with all the money the Goal holds unless it is kept, or
 * `null` while a box is not filled in. `values` are `endingValues`'. */
export function endingBody(
	to: EndedState,
	values: DestinationValues,
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	others: readonly GoalItem[],
	{
		withdrawalId,
		secondId,
		now,
	}: { withdrawalId: string; secondId: string; now: Date },
	f: GoalFormats,
): GoalStateInput | null {
	const change = { state: to, changedAt: now.toISOString() };
	if (values.to === "keep") return change;
	const destination = destinationBody(values, others, secondId);
	if (destination === null) return null;
	return {
		...change,
		money: {
			kind: "take-out",
			withdrawalId,
			amountMinor: progressMinor,
			currency: f.currency,
			...datedNow(now, f),
			createdAt: now.toISOString(),
			to: destination,
		},
	};
}

const BOXES = {
	"money.to.payee": "payee",
	"money.to.category": "category",
	"money.to.goalId": "toGoalId",
} as const satisfies Record<string, DestinationField>;

/** The server's messages under the dialog's boxes. One about the amount has no box: it is the
 * dialog's own line. */
export const placeEnding = (fields: Record<string, string>) =>
	placeUnder<DestinationField>(fields, BOXES);
