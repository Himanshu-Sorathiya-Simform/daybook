import { moneyOf } from "@/lib/budgets/labels";
import {
	firstDayOf,
	lastDayOf,
	monthOf,
	monthsFrom,
	shiftMonth,
} from "@/lib/budgets/months";
import { formatDateYear, formatMonth, formatShortDate } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import { createdMonth } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import { todayIn } from "@/lib/time";
import { type Axis, axisOf } from "./axis";
import { goalStatus, latenessText } from "./status";

/** How far ahead the Timeline runs, in months from now (D-700). */
export const TIMELINE_MONTHS = { least: 6, most: 36 } as const;

/** The room a month's name takes on the axis, in pixels, and the least the last one needs. */
const TICK_ROOM = 62;
const LAST_TICK_ROOM = 52;
/** How many months apart the names can be. */
const TICK_STEPS = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120] as const;

/** The later of two `YYYY-MM` months or `YYYY-MM-DD` days, which sort as text. */
const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** The axis of the Timeline (BR-F06-37): from the first month of the earliest Goal to a month
 * after the latest target date or projected month, at least 6 and at most 36 months ahead. */
export function timelineAxis(
	goals: readonly GoalItem[],
	{ today, timezone }: Pick<GoalFormats, "today" | "timezone">,
): Axis {
	const month = monthOf(today);
	let first = month;
	let last = month;
	for (const goal of goals) {
		first = earlier(first, createdMonth(goal.createdAt, timezone));
		if (goal.targetDate !== null) last = later(last, monthOf(goal.targetDate));
		if (goal.projectedMonth !== null) last = later(last, goal.projectedMonth);
	}
	const end = earlier(
		later(shiftMonth(last, 1), shiftMonth(month, TIMELINE_MONTHS.least)),
		shiftMonth(month, TIMELINE_MONTHS.most),
	);
	return axisOf(firstDayOf(first), lastDayOf(end));
}

export type Tick = { month: string; at: number; label: string };

/** The months named along the axis, as many as fit in `width` pixels. The first of each year
 * has its year. */
export function timelineTicks(
	axis: Axis,
	width: number,
	f: Pick<GoalFormats, "dateLocale">,
): Tick[] {
	const first = monthOf(axis.from);
	const total = monthsFrom(first, monthOf(axis.end)) + 1;
	const step =
		TICK_STEPS.find((each) => (total / each) * TICK_ROOM <= width) ?? 120;
	const ticks: Tick[] = [];
	let year = "";
	for (let count = 0; count < total; count += step) {
		const month = shiftMonth(first, count);
		const at = axis.place(firstDayOf(month));
		if (count > 0 && (1 - at) * width < LAST_TICK_ROOM) break;
		const isNewYear = month.slice(0, 4) !== year;
		year = month.slice(0, 4);
		ticks.push({
			month,
			at,
			label: formatMonth(month, f, isNewYear ? "short" : "shortName"),
		});
	}
	return ticks;
}

/** One Goal on the Timeline: places along the axis as shares of its length, and its words. */
export type TimelineRow = {
	/** The whole row in one reading. */
	name: string;
	/** "₹25,000.00 to go", or "Target reached". */
	toGo: string;
	/** The bar, from its creation to today. */
	bar: { from: number; to: number };
	/** Where the dots end, and whether the projected month lies on the axis. */
	dots: { to: number; isOff: boolean } | null;
	/** Its target date. Off the axis it has no mark, and its date stands at the edge. One in the
	 * past is written before its mark, clear of the line of today. */
	date: { at: number; text: string; isOff: boolean; isPast: boolean } | null;
	/** "Sept 2027 at your pace, 6 months late", or its status. */
	note: { at: number; text: string };
};

/** What stands under the bar (BR-F06-37): the projected month, unless the status says more. */
function noteText(goal: GoalItem, f: GoalFormats): string {
	const { projectedMonth, paceStatus } = goal;
	const isStatus =
		projectedMonth === null
		|| goal.locked
		|| paceStatus === "due"
		|| paceStatus === "passed";
	if (!isStatus)
		return `${formatMonth(projectedMonth, f, "short")} at your pace${latenessText(goal)}`;
	const status = goalStatus(goal, f);
	return status === null ? "" : `${status.lead} ${status.rest}`.trim();
}

/** "Vacation, ₹25,000.00 to go. Behind. At your pace, about Sept 2027, 6 months late. Your
 * date: 31 Mar 2027." */
function rowName(goal: GoalItem, toGo: string, f: GoalFormats): string {
	const status = goalStatus(goal, f);
	const saysReached = goal.paceStatus === "reached" && !goal.locked;
	return [
		`${goal.name}, ${toGo}.`,
		// What is left already says that it is reached.
		saysReached ? null : status?.lead,
		status?.rest,
		goal.targetDate && `Your date: ${formatDateYear(goal.targetDate, f)}.`,
	]
		.filter(Boolean)
		.join(" ");
}

export function timelineRow(
	goal: GoalItem,
	axis: Axis,
	f: GoalFormats,
): TimelineRow {
	const { targetDate, projectedMonth } = goal;
	const today = axis.place(f.today);
	const reachedOn = projectedMonth === null ? null : lastDayOf(projectedMonth);
	const toGo =
		goal.remainingMinor > 0 ?
			`${moneyOf(goal.remainingMinor, f)} to go`
		:	"Target reached";
	const dots =
		reachedOn === null ? null : (
			{ to: axis.place(reachedOn), isOff: reachedOn > axis.end }
		);
	return {
		name: rowName(goal, toGo, f),
		toGo,
		bar: {
			from: axis.place(todayIn(f.timezone, new Date(goal.createdAt))),
			to: today,
		},
		dots,
		date:
			targetDate === null ? null : (
				{
					at: axis.place(targetDate),
					text: formatShortDate(targetDate, f),
					isOff: targetDate > axis.end,
					isPast: targetDate < f.today,
				}
			),
		note: { at: dots?.to ?? today, text: noteText(goal, f) },
	};
}
