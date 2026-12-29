import { moneyOf } from "@/lib/budgets/labels";
import { monthOf } from "@/lib/budgets/months";
import { maxMinor } from "@/lib/currency";
import { formatMonth } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { takeOutLimitMessage } from "@/lib/goals/messages";
import type { GoalTakeOutInput } from "@/lib/goals/schemas";
import {
	destinationBody,
	type DestinationField,
	type DestinationKind,
	destinationMessages,
	type DestinationValues,
} from "./destination";
import {
	amountIssue,
	amountOf,
	datedNow,
	type Effect,
	goalEffect,
	unallocatedEffect,
} from "./money";
import { placeUnder } from "./place";

/** Take money out's logic (BR-F06-25). */

export type TakeOutValues = DestinationValues & { amount: string };
export type TakeOutField = "amount" | DestinationField;
export type TakeOutMessages = Partial<Record<TakeOutField, string>>;

type Held = Pick<GoalItem, "name" | "progressMinor">;

/** "₹5,000.00 is in Vacation." */
export const inItText = ({ name, progressMinor }: Held, f: GoalFormats): string =>
	`${moneyOf(progressMinor, f)} is in ${name}.`;

/** Whether one withdrawal can take all of it (MON-5's largest amount). */
export const canTakeAll = (
	{ progressMinor }: Pick<GoalItem, "progressMinor">,
	f: Pick<GoalFormats, "currency">,
): boolean => progressMinor > 0 && progressMinor <= maxMinor(f.currency);

/** "You can take out at most ₹5,000.00 from Vacation.", or `null`. */
export function overText(
	amountMinor: number | null,
	{ name, progressMinor }: Held,
	f: GoalFormats,
): string | null {
	return amountMinor !== null && amountMinor > progressMinor ?
			takeOutLimitMessage(name, moneyOf(progressMinor, f))
		:	null;
}

/** The amount that can be taken out as typed, or `null`. */
export function takenMinor(
	values: Pick<TakeOutValues, "amount">,
	goal: Held,
	f: GoalFormats,
): number | null {
	const amountMinor = amountOf(values.amount, f);
	return overText(amountMinor, goal, f) === null ? amountMinor : null;
}

/** The message under each box. */
export function takeOutMessages(
	values: TakeOutValues,
	goal: Held,
	others: readonly GoalItem[],
	f: GoalFormats,
): TakeOutMessages {
	const amount =
		amountIssue(values.amount, f)
		?? overText(amountOf(values.amount, f), goal, f);
	return {
		...(amount === null ? {} : { amount }),
		...destinationMessages(values, others),
	};
}

/** The month's spending as far as it is known: `"loading"`, or `null` when its read failed, which
 * leaves its line out (BR-F06-49). */
export type MonthSpending = number | "loading" | null;

/** What taking `amountMinor` out changes: the Goal; for an expense, the month's spending; and
 * what is unallocated, which only grows when the money comes back to it. */
export function takeOutEffects(
	goal: GoalItem,
	amountMinor: number,
	kind: DestinationKind,
	{
		unallocatedMinor,
		spending,
	}: { unallocatedMinor: number; spending: MonthSpending },
	f: GoalFormats,
): Effect[] {
	const effects = [goalEffect(goal, -amountMinor, f)];
	if (kind === "expense" && spending !== null) {
		const isLoading = spending === "loading";
		const spent = isLoading ? 0 : spending;
		effects.push({
			label: `Spending in ${formatMonth(monthOf(f.today), f, "name")}`,
			before: moneyOf(spent, f),
			after: moneyOf(spent + amountMinor, f),
			isLoading,
		});
	}
	effects.push(
		unallocatedEffect(
			unallocatedMinor,
			kind === "unallocated" ? amountMinor : 0,
			f,
		),
	);
	return effects;
}

/** What the button says: "Take out ₹2,000.00", "Take out and add expense", "Move ₹2,000.00", or
 * "Take money out" without an amount. */
export function takeOutLabel(
	amountMinor: number | null,
	kind: DestinationKind,
	f: GoalFormats,
): string {
	if (amountMinor === null) return "Take money out";
	if (kind === "expense") return "Take out and add expense";
	const what = kind === "goal" ? "Move" : "Take out";
	return `${what} ${moneyOf(amountMinor, f)}`;
}

/** The request (F06 section 11), dated now, or `null` while a box is not filled in. */
export function takeOutBody(
	values: TakeOutValues,
	others: readonly GoalItem[],
	{
		withdrawalId,
		secondId,
		now,
	}: { withdrawalId: string; secondId: string; now: Date },
	f: GoalFormats,
): GoalTakeOutInput | null {
	const amountMinor = amountOf(values.amount, f);
	const to = destinationBody(values, others, secondId);
	if (amountMinor === null || to === null) return null;
	return {
		withdrawalId,
		amountMinor,
		currency: f.currency,
		...datedNow(now, f),
		createdAt: now.toISOString(),
		to,
	};
}

const BOXES = {
	amountMinor: "amount",
	"to.payee": "payee",
	"to.category": "category",
	"to.goalId": "toGoalId",
} as const satisfies Record<string, TakeOutField>;

/** The server's messages under Take money out's boxes. */
export const placeTakeOut = (fields: Record<string, string>) =>
	placeUnder<TakeOutField>(fields, BOXES);
