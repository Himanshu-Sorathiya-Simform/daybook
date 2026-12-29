import { type Month, monthOf, monthsFrom, shiftMonth } from "@/lib/budgets/months";
import { compareCodeUnits } from "@/lib/compare";
import { divideHalfAway, divideUp, percentTenths } from "@/lib/money";
import { todayIn } from "@/lib/time";

import {
	AVERAGE_MONTHS,
	type GoalFigures,
	type GoalRecord,
	type PaceStatus,
	PROJECTION_MONTHS,
	type RequiredStatus,
} from "./model";

/** The figures of a Goal (F06, BR-F06-16, BR-F06-33 to BR-F06-35), shared by the server and the
 * dialogs' previews, so what a preview shows is what is saved (BR-F06-29). Money is integers in
 * the minor unit (MON-1), and every month is a calendar month in the profile's zone. */

/** The user's current day and zone, from the request clock on the server (BR-P2-43). */
export type Clock = { today: string; timezone: string };

/** What a Goal's confirmed Transactions add up to. */
export type GoalMoney = {
	/** Contributions less withdrawals, all time (TXN-5). */
	progressMinor: number;
	/** The same, dated in the current month. */
	addedThisMonthMinor: number;
	/** The same for each of the 3 months before it, newest first: October, September, August on
	 * golden. A month with nothing in it is 0. */
	recentMonthsMinor: readonly number[];
};

/** Progress ÷ target in tenths of a percent, rounded half away from zero, but at most 99.9%
 * while the target is not reached (D-693). Golden Vacation: 167. */
export function goalPercentTenths(
	progressMinor: number,
	targetMinor: number,
): number {
	const tenths = percentTenths(progressMinor, targetMinor);
	return progressMinor < targetMinor ? Math.min(tenths, 999) : tenths;
}

/** What is left to save, never below zero. */
export function remainingMinor(progressMinor: number, targetMinor: number): number {
	return Math.max(0, targetMinor - progressMinor);
}

/** How many full months an average covers (BR-F06-33, BR-F06-36): those from `first` up to the
 * month before `month`, at most 3. 0 when `first` is `month` itself or later. */
export function averagedMonths(first: Month, month: Month): number {
	return Math.min(AVERAGE_MONTHS, Math.max(0, monthsFrom(first, month)));
}

/** The average of the newest `count` months of `recentMinor`, rounded half away from zero, or
 * `null` when there is no full month yet. Months with nothing in them count (D-683). */
export function monthlyAverage(
	recentMinor: readonly number[],
	count: number,
): number | null {
	if (count === 0) return null;
	const sum = recentMinor.slice(0, count).reduce((total, each) => total + each, 0);
	return divideHalfAway(sum, count);
}

/** The month a Goal was created in, in the profile's zone. */
export function createdMonth(createdAt: string, timezone: string): Month {
	return monthOf(todayIn(timezone, new Date(createdAt)));
}

/** The required monthly amount and its case, the first that matches (BR-F06-16, D-101). */
export function requiredMonthly(
	goal: Pick<GoalRecord, "state" | "targetMinor" | "targetDate">,
	progressMinor: number,
	today: string,
): { requiredStatus: RequiredStatus; requiredMonthlyMinor: number | null } {
	const none = { requiredStatus: "none", requiredMonthlyMinor: null } as const;
	if (goal.state !== "active") return none;
	if (progressMinor >= goal.targetMinor)
		return { requiredStatus: "reached", requiredMonthlyMinor: null };
	if (goal.targetDate === null) return none;
	if (goal.targetDate < today)
		return { requiredStatus: "passed", requiredMonthlyMinor: null };
	const remaining = goal.targetMinor - progressMinor;
	const months = monthsFrom(monthOf(today), monthOf(goal.targetDate));
	return months === 0 ?
			{ requiredStatus: "dueThisMonth", requiredMonthlyMinor: remaining }
		:	{
				requiredStatus: "monthly",
				requiredMonthlyMinor: divideUp(remaining, months),
			};
}

/** The month a pace reaches the target in, or `null` without a pace above zero, with nothing
 * left to save, or beyond 600 months (BR-F06-33). */
export function projectedMonth(
	paceMinor: number | null,
	remaining: number,
	month: Month,
): Month | null {
	if (paceMinor === null || paceMinor <= 0 || remaining <= 0) return null;
	const months = divideUp(remaining, paceMinor);
	return months > PROJECTION_MONTHS ? null : shiftMonth(month, months);
}

/** This month's share (BR-F06-33): what the current month takes when it counts too, less what
 * it already has. At least 0, and at most what remains: a withdrawal this month can otherwise
 * ask for more than the target needs. `months` counts those after this one, up to the target's. */
function startNow({
	targetMinor,
	progressMinor,
	addedThisMonthMinor,
	months,
}: {
	targetMinor: number;
	progressMinor: number;
	addedThisMonthMinor: number;
	months: number;
}): number {
	const before = progressMinor - addedThisMonthMinor;
	const share = divideUp(targetMinor - before, months + 1) - addedThisMonthMinor;
	return Math.min(Math.max(0, share), remainingMinor(progressMinor, targetMinor));
}

/** The first status that matches (BR-F06-34), for an active Goal. */
function paceStatusOf(figures: {
	requiredStatus: RequiredStatus;
	requiredMonthlyMinor: number | null;
	paceMinor: number | null;
	startNowMinor: number | null;
	addedThisMonthMinor: number;
}): PaceStatus {
	const { requiredStatus, requiredMonthlyMinor, paceMinor } = figures;
	if (requiredStatus === "reached") return "reached";
	if (requiredStatus === "passed") return "passed";
	if (requiredStatus === "dueThisMonth") return "due";
	const monthly = requiredStatus === "monthly";
	if (monthly && figures.addedThisMonthMinor > 0 && figures.startNowMinor === 0)
		return "onTime";
	if (paceMinor === null) return "early";
	if (monthly)
		return paceMinor >= (requiredMonthlyMinor as number) ? "onPace" : "behind";
	return paceMinor > 0 ? "noDate" : "idle";
}

/** Every figure of a Goal. A completed or archived one keeps its progress, percent and
 * remaining amount, and has no pace, share or status. */
export function goalFigures(
	goal: Pick<GoalRecord, "state" | "targetMinor" | "targetDate" | "createdAt">,
	money: GoalMoney,
	{ today, timezone }: Clock,
): GoalFigures {
	const { progressMinor, addedThisMonthMinor, recentMonthsMinor } = money;
	const { targetMinor, targetDate } = goal;
	const month = monthOf(today);
	const remaining = remainingMinor(progressMinor, targetMinor);
	const required = requiredMonthly(goal, progressMinor, today);
	const figures = {
		progressMinor,
		percentTenths: goalPercentTenths(progressMinor, targetMinor),
		remainingMinor: remaining,
		...required,
		addedThisMonthMinor,
	};
	if (goal.state !== "active") {
		return {
			...figures,
			paceMinor: null,
			projectedMonth: null,
			startNowMinor: null,
			paceStatus: null,
		};
	}
	const paceMinor = monthlyAverage(
		recentMonthsMinor,
		averagedMonths(createdMonth(goal.createdAt, timezone), month),
	);
	const startNowMinor =
		required.requiredStatus === "monthly" ?
			startNow({
				targetMinor,
				progressMinor,
				addedThisMonthMinor,
				months: monthsFrom(month, monthOf(targetDate as string)),
			})
		:	null;
	return {
		...figures,
		paceMinor,
		projectedMonth: projectedMonth(paceMinor, remaining, month),
		startNowMinor,
		paceStatus: paceStatusOf({
			...required,
			paceMinor,
			startNowMinor,
			addedThisMonthMinor,
		}),
	};
}

const STATE_ORDER = { active: 0, completed: 1, archived: 2 } as const;

/** Sorts after every date and written instant, for a Goal without one. */
const LAST = "~";

type Orderable = Pick<
	GoalRecord,
	"id" | "state" | "targetDate" | "createdAt" | "completedAt" | "archivedAt"
> & { requiredStatus: RequiredStatus };

/** A Goal whose date passed needs no rank of its own: its date is before all the others. */
const activeRank = ({ requiredStatus }: Orderable) =>
	requiredStatus === "reached" ? 0 : 1;

/**
 * The page's order (BR-F06-35, D-688), as a comparator. Active Goals first: those that reached
 * their target, then those whose date passed, then the rest; within each, the nearest target
 * date, none last, then the oldest. Then completed and archived ones, the latest to end first.
 */
export function compareGoals(a: Orderable, b: Orderable): number {
	if (a.state !== b.state) return STATE_ORDER[a.state] - STATE_ORDER[b.state];
	if (a.state !== "active") {
		const ended = (goal: Orderable) => goal.completedAt ?? goal.archivedAt ?? "";
		return compareCodeUnits(ended(b), ended(a)) || compareCodeUnits(a.id, b.id);
	}
	return (
		activeRank(a) - activeRank(b)
		|| compareCodeUnits(a.targetDate ?? LAST, b.targetDate ?? LAST)
		|| compareCodeUnits(a.createdAt, b.createdAt)
		|| compareCodeUnits(a.id, b.id)
	);
}
