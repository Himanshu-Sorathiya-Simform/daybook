import { formatAmountInput } from "@/lib/amount";
import { moneyOf } from "@/lib/budgets/labels";
import { monthOf } from "@/lib/budgets/months";
import { maxMinor } from "@/lib/currency";
import type { GoalItem } from "@/lib/goals/answers";
import { requiredMonthly } from "@/lib/goals/figures";
import { type GoalFormats, targetMonthName } from "@/lib/goals/labels";
import { suggestedMinor } from "@/lib/goals/suggest";
import { todayIn } from "@/lib/time";
import { noteSchema, windowStart } from "@/lib/transactions/entry-fields";
import type { Transaction } from "@/lib/transactions/model";
import { localTime, toOccurred } from "@/lib/transactions/occurred";
import {
	TRANSACTION_MESSAGES,
	type TransactionCreateInput,
} from "@/lib/transactions/schemas";
import { ADD_TEXT } from "./messages";
import {
	amountIssue,
	amountOf,
	datedNow,
	type Effect,
	goalEffect,
	unallocatedEffect,
} from "./money";
import { placeUnder } from "./place";

/** Add money's logic (BR-F06-24): what it starts with, its quick amounts, what each box says,
 * what changes and what it sends. */

export type AddValues = {
	amount: string;
	/** `null` for today, whichever day that is when it is saved. */
	date: string | null;
	note: string;
};
export type AddField = keyof AddValues;
export type AddMessages = Partial<Record<AddField, string>>;

/** The suggestion (BR-F06-42), at most what one Transaction can hold, dated today. A Goal with
 * none starts empty. */
export function startAdd(goal: GoalItem, f: GoalFormats): AddValues {
	const suggested = Math.min(suggestedMinor(goal), maxMinor(f.currency));
	return {
		amount: suggested > 0 ? formatAmountInput(suggested, f) : "",
		date: null,
		note: "",
	};
}

export type QuickAmount = { amountMinor: number; label: string };

/**
 * The quick amounts, in this order, each above zero, once and small enough for one Transaction
 * (MON-5): this month's share; the usual
 * month of a Goal without a date; the last contribution while it is less than what remains; and
 * what remains. `rows` are the Goal's Transactions, newest first, or `undefined` while they load
 * or when they failed, which leaves the last contribution out.
 */
export function quickAmounts(
	goal: GoalItem,
	rows: readonly Transaction[] | undefined,
	f: GoalFormats,
): QuickAmount[] {
	const { remainingMinor, startNowMinor, paceMinor, targetDate } = goal;
	const amounts: QuickAmount[] = [];
	const offer = (amountMinor: number, words: string) => {
		if (
			amountMinor > 0
			&& amountMinor <= maxMinor(f.currency)
			&& amounts.every((each) => each.amountMinor !== amountMinor)
		)
			amounts.push({
				amountMinor,
				label: `${moneyOf(amountMinor, f)}${words}`,
			});
	};
	if (startNowMinor !== null && targetDate !== null)
		offer(
			startNowMinor,
			` keeps ${targetMonthName(monthOf(targetDate), f)} on time`,
		);
	if (targetDate === null)
		offer(Math.min(paceMinor ?? 0, remainingMinor), ", your usual month");
	const last = rows?.find((row) => row.type === "goal_contribution");
	if (last && last.amountMinor < remainingMinor)
		offer(last.amountMinor, " like last time");
	offer(remainingMinor, " finishes it");
	return amounts;
}

/** The message under each box (F03 section 8). The date has to be in the entry window of the
 * day it is `now`. */
export function addMessages(
	values: AddValues,
	now: Date,
	f: GoalFormats,
): AddMessages {
	const messages: AddMessages = {};
	const amount = amountIssue(values.amount, f);
	if (amount !== null) messages.amount = amount;
	const today = todayIn(f.timezone, now);
	const { date } = values;
	if (date !== null && (date < windowStart(today) || date > today))
		messages.date = TRANSACTION_MESSAGES.dateOutOfWindow;
	const note = noteSchema.safeParse(values.note).error?.issues[0]?.message;
	if (note !== undefined) messages.note = note;
	return messages;
}

/** "Needed to make March", for a Goal that must save each month until its date. */
function neededEffect(
	goal: GoalItem,
	amountMinor: number,
	f: GoalFormats,
): Effect | null {
	const { requiredMonthlyMinor, targetDate } = goal;
	if (requiredMonthlyMinor === null || targetDate === null) return null;
	if (goal.requiredStatus !== "monthly") return null;
	const each = (minor: number) => `${moneyOf(minor, f)} a month`;
	const next = requiredMonthly(goal, goal.progressMinor + amountMinor, f.today);
	return {
		label: `Needed to make ${targetMonthName(monthOf(targetDate), f)}`,
		before: each(requiredMonthlyMinor),
		after:
			next.requiredMonthlyMinor === null ?
				ADD_TEXT.reached
			:	each(next.requiredMonthlyMinor),
	};
}

/** What adding `amountMinor` changes: the Goal, what it needs each month, and what is
 * unallocated. */
export function addEffects(
	goal: GoalItem,
	amountMinor: number,
	unallocatedMinor: number,
	f: GoalFormats,
): Effect[] {
	const needed = neededEffect(goal, amountMinor, f);
	return [
		goalEffect(goal, amountMinor, f),
		...(needed ? [needed] : []),
		unallocatedEffect(unallocatedMinor, -amountMinor, f),
	];
}

/** "Add ₹5,000.00", or "Add money" without an amount. */
export const addLabel = (amountMinor: number | null, f: GoalFormats): string =>
	amountMinor === null ? "Add money" : `Add ${moneyOf(amountMinor, f)}`;

/** The contribution (F03 section 11), or `null` while the amount cannot be read. It has the
 * current time, on the chosen date. */
export function addBody(
	values: AddValues,
	{ goalId, id, now }: { goalId: string; id: string; now: Date },
	f: GoalFormats,
): TransactionCreateInput | null {
	const amountMinor = amountOf(values.amount, f);
	if (amountMinor === null) return null;
	const { date } = values;
	return {
		id,
		type: "goal_contribution",
		amountMinor,
		currency: f.currency,
		...(date === null ?
			datedNow(now, f)
		:	toOccurred(date, localTime(now.toISOString(), f.timezone), f.timezone)),
		createdAt: now.toISOString(),
		goalId,
		note: values.note,
	};
}

const BOXES = {
	amountMinor: "amount",
	occurredOn: "date",
	occurredAt: "date",
	note: "note",
} as const satisfies Record<string, AddField>;

/** The server's messages under Add money's boxes. */
export const placeAdd = (fields: Record<string, string>) =>
	placeUnder<AddField>(fields, BOXES);
