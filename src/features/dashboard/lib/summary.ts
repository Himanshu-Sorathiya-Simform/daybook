import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { type DailyOut, daysInMonth } from "@/lib/dashboard/figures";
import { transactionsHref } from "@/lib/transactions/url";

/** Which of the summary's two views of spending shows (BR-F08-29). */
export type StripView = "daily" | "pace";

/** Out for each day of `month`, the 1st first (BR-F08-30): the days `daily` has no entry for
 * are 0. `daily` also holds the month before, which is left out. */
export function dayOuts(daily: readonly DailyOut[], month: Month): number[] {
	const outs = Array.from({ length: daysInMonth(month) }, () => 0);
	for (const entry of daily) {
		if (entry.date.slice(0, 7) !== month) continue;
		const index = Number(entry.date.slice(8, 10)) - 1;
		outs[index] = (outs[index] ?? 0) + entry.outMinor;
	}
	return outs;
}

/** The day of the month that is today, in the current month only (the answer is `partial`),
 * else `undefined`: a past month has no later days. `today` is the profile's date. */
export function todayOfMonth(
	data: Pick<DashboardAnswer, "partial">,
	today: string,
): number | undefined {
	return data.partial ? dayOfDate(today) : undefined;
}

/** `YYYY-MM-DD` for day `day` of `month`. */
export function dayDate(month: Month, day: number): string {
	return `${month}-${String(day).padStart(2, "0")}`;
}

/** The day of month a `YYYY-MM-DD` date is. */
export const dayOfDate = (date: string): number => Number(date.slice(8, 10));

/** How "Where net savings went" is drawn (BR-F08-08): a split bar, with To Goals' share of net
 * savings; or, when net savings is below zero, the below-zero form. The share is capped at 1,
 * since Goals can take more than the month saved. */
export type NetSplit = { kind: "split"; toGoalsShare: number } | { kind: "below" };

export function netSplit(netMinor: number, toGoalsMinor: number): NetSplit {
	if (netMinor < 0) return { kind: "below" };
	if (netMinor === 0 || toGoalsMinor <= 0)
		return { kind: "split", toGoalsShare: 0 };
	return { kind: "split", toGoalsShare: Math.min(1, toGoalsMinor / netMinor) };
}

/** Spending: the month's Out, expenses and refunds (BR-F08-08). */
export function spentHref(month: Month, currency: CurrencyCode): string {
	return transactionsHref(
		{
			from: firstDayOf(month),
			to: lastDayOf(month),
			type: ["expense", "refund"],
		},
		currency,
	);
}

/** Income: the month's income Transactions (BR-F08-08). */
export function incomeHref(month: Month, currency: CurrencyCode): string {
	return transactionsHref(
		{ from: firstDayOf(month), to: lastDayOf(month), type: ["income"] },
		currency,
	);
}

/** To Goals: the month's contributions to and withdrawals from Goals (BR-F08-08). */
export function toGoalsHref(month: Month, currency: CurrencyCode): string {
	return transactionsHref(
		{
			from: firstDayOf(month),
			to: lastDayOf(month),
			type: ["goal_contribution", "goal_withdrawal"],
		},
		currency,
	);
}

/** One day's Transactions (BR-F08-31). */
export function dayHref(date: string, currency: CurrencyCode): string {
	return transactionsHref({ from: date, to: date }, currency);
}
