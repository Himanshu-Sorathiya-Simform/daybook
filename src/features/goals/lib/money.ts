import { startOfMinute } from "date-fns";

import { amountMessage, parseAmount } from "@/lib/amount";
import { moneyOf, percentOf } from "@/lib/budgets/labels";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import { goalPercentTenths } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import { todayIn } from "@/lib/time";
import { MONEY_TEXT } from "./messages";

/** What the money dialogs share (BR-F06-24 to BR-F06-26, BR-F06-28): who may use them, how an
 * amount reads, when it is dated and what it changes. */

/** Whether the panel offers Add money. */
export const canAddMoney = (goal: Pick<GoalItem, "state" | "locked">): boolean =>
	goalAccepts(goal).contribution;

/** Whether the panel offers Take money out: only while there is some in it. */
export const canTakeOut = (
	goal: Pick<GoalItem, "state" | "locked" | "progressMinor">,
): boolean => goalAccepts(goal).withdrawal && goal.progressMinor > 0;

/** The Goal as last read, or as it was when the dialog opened once it is gone. */
export const savedGoal = (list: Pick<GoalList, "items">, opened: GoalItem) =>
	list.items.find((goal) => goal.id === opened.id) ?? opened;

/** The amount as typed, or `null` while it does not read as one. */
export function amountOf(text: string, f: GoalFormats): number | null {
	const amount = parseAmount(text, f);
	return amount.ok ? amount.minor : null;
}

/** What is wrong with the amount as typed, in F03's words, or `null`. */
export function amountIssue(text: string, f: GoalFormats): string | null {
	const amount = parseAmount(text, f);
	return amount.ok ? null : amountMessage(amount.error, f);
}

/** The dates of a Transaction made at `now`: in whole minutes (BR-F03-06), on the profile
 * zone's day. */
export const datedNow = (now: Date, f: Pick<GoalFormats, "timezone">) => ({
	occurredAt: startOfMinute(now).toISOString(),
	occurredOn: todayIn(f.timezone, now),
});

/** One line of "What changes". `isLoading` holds its place while a figure loads. */
export type Effect = {
	label: string;
	before: string;
	after: string;
	isLoading?: boolean;
};

const held = (goal: GoalItem, minor: number, f: GoalFormats): string =>
	goal.state === "active" ?
		`${moneyOf(minor, f)} · ${percentOf(goalPercentTenths(minor, goal.targetMinor), f)}`
	:	moneyOf(minor, f);

/** What the Goal holds once `changeMinor` went in, or came out below 0. A completed or archived
 * one has no percent, as in its panel. */
export const goalEffect = (
	goal: GoalItem,
	changeMinor: number,
	f: GoalFormats,
): Effect => ({
	label: goal.name,
	before: held(goal, goal.progressMinor, f),
	after: held(goal, goal.progressMinor + changeMinor, f),
});

/** What is unallocated once `changeMinor` came back to it, or left it below 0. */
export const unallocatedEffect = (
	unallocatedMinor: number,
	changeMinor: number,
	f: GoalFormats,
): Effect => ({
	label: MONEY_TEXT.unallocated,
	before: moneyOf(unallocatedMinor, f),
	after: moneyOf(unallocatedMinor + changeMinor, f),
});

/** What every request that moves money has. */
export type MoneyBody = { occurredAt: string; createdAt: string };

/** What a request asks for, apart from the minute it was sent, to tell two presses apart. */
export function valuesOf(body: MoneyBody): string {
	return JSON.stringify({ ...body, occurredAt: null, createdAt: null });
}
