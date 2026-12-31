import { moneyOf } from "@/lib/budgets/labels";
import { monthOf, shiftMonth } from "@/lib/budgets/months";
import { formatMonth } from "@/lib/date-format";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { PAGE_TEXT } from "./messages";

/** The header's count (BR-F06-22): "2 of 3 active" with a limit, "2 active" without one. */
export function activeCountText({
	activeCount,
	limit,
}: Pick<GoalSummary, "activeCount" | "limit">): string {
	return limit === null ?
			`${activeCount} active`
		:	`${activeCount} of ${limit} active`;
}

/** What is left to save over `goals`, "₹1,15,000.00 to go", or `null` with nothing left. */
export function toGoText(
	goals: readonly Pick<GoalItem, "remainingMinor">[],
	f: GoalFormats,
): string | null {
	const left = goals.reduce((sum, goal) => sum + goal.remainingMinor, 0);
	return left > 0 ? `${moneyOf(left, f)} to go` : null;
}

const moved = (minor: number, f: GoalFormats) =>
	`${moneyOf(Math.abs(minor), f)} ${minor < 0 ? "taken out" : "added"}`;

/** What went into Goals lately (BR-F06-22): this month's, or last month's when this one has
 * nothing yet. */
function monthText(
	{ thisMonthMinor, lastMonthMinor }: GoalSummary["toGoals"],
	f: GoalFormats,
): string {
	const month = monthOf(f.today);
	const now = formatMonth(month, f, "name");
	const before = formatMonth(shiftMonth(month, -1), f, "name");
	if (thisMonthMinor !== 0) return `${moved(thisMonthMinor, f)} in ${now}`;
	if (lastMonthMinor !== 0)
		return `${moved(lastMonthMinor, f)} in ${before}, nothing yet in ${now}`;
	return `nothing added in ${before} or ${now}`;
}

/** The line under what is saved: "₹1,15,000.00 to go · ₹7,000.00 added in October, nothing
 * yet in November". */
export function savedLine(
	{ items, summary }: Pick<GoalList, "items" | "summary">,
	f: GoalFormats,
): string {
	const toGo = toGoText(
		items.filter((goal) => goal.state === "active"),
		f,
	);
	const month = monthText(summary.toGoals, f);
	if (toGo !== null) return `${toGo} · ${month}`;
	return month.charAt(0).toUpperCase() + month.slice(1);
}

/** The part of everything saved that is in Goals, from 0 to 100, for the split bar. All of it
 * when Goals hold more than was ever saved. */
export function inGoalsPercent({
	savedMinor,
	netSavingsAllTimeMinor,
}: Pick<GoalSummary, "savedMinor" | "netSavingsAllTimeMinor">): number {
	if (savedMinor <= 0) return 0;
	if (savedMinor >= netSavingsAllTimeMinor) return 100;
	return (savedMinor / netSavingsAllTimeMinor) * 100;
}

/** The empty page's body, naming what is saved and not set aside when there is some
 * (BR-F06-45). */
export function emptyBody(unallocatedMinor: number, f: GoalFormats): string {
	return unallocatedMinor > 0 ?
			`${PAGE_TEXT.emptyBody} You have ${moneyOf(unallocatedMinor, f)} saved that isn't set aside for anything.`
		:	PAGE_TEXT.emptyBody;
}
