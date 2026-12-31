import type { FigureTableRow } from "@/components/data/FigureTable";
import { moneyOf } from "@/lib/budgets/labels";
import {
	firstDayOf,
	lastDayOf,
	type Month,
	monthOf,
	monthsFrom,
} from "@/lib/budgets/months";
import { compareCodeUnits } from "@/lib/compare";
import { formatDateYear, formatMonth, formatShortDate } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import { createdMonth } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import type { Transaction } from "@/lib/transactions/model";
import { axisOf } from "./axis";
import { CHART_TEXT } from "./messages";

/** The furthest projected month a chart without a date runs to, in months from now (D-700). */
export const CHART_MONTHS_AHEAD = 60;

/** The plot's height above its highest amount, so a line never sits on the top edge. */
const HEADROOM = 1.1;

/** The fields of a Transaction a chart draws. */
export type Moved = Pick<Transaction, "type" | "amountMinor" | "occurredOn">;

/** What lies ahead of today: where the chart ends, the target date it leads to, and where the
 * pace leads. */
type Ahead = {
	end: string;
	/** The target date, when the Goal still saves toward one that is after today. */
	date: string | null;
	/** Where the dotted line ends, and whether that is the target reached. */
	pace: { on: string; minor: number; reachedIn: Month | null } | null;
};

/**
 * What the chart shows after today (BR-F06-38, D-700, D-705). A Goal that ended, or that has
 * its target, has nothing ahead and ends today. Otherwise it ends at a target date ahead, else
 * at the end of a projected month at most 60 months away, else today.
 */
export function chartAhead(goal: GoalItem, today: string): Ahead {
	const { projectedMonth, paceMinor, targetDate, targetMinor } = goal;
	const nothing: Ahead = { end: today, date: null, pace: null };
	if (goal.state !== "active" || goal.remainingMinor === 0) return nothing;
	const month = monthOf(today);
	if (targetDate === null || targetDate <= today) {
		if (
			projectedMonth === null
			|| monthsFrom(month, projectedMonth) > CHART_MONTHS_AHEAD
		)
			return nothing;
		const on = lastDayOf(projectedMonth);
		return {
			end: on,
			date: null,
			pace: { on, minor: targetMinor, reachedIn: projectedMonth },
		};
	}
	const ahead = { end: targetDate, date: targetDate };
	const months = monthsFrom(month, monthOf(targetDate));
	// A date later this month leaves no month for the pace to add to.
	if (paceMinor === null || months === 0) return { ...ahead, pace: null };
	if (projectedMonth !== null && projectedMonth < monthOf(targetDate))
		return {
			...ahead,
			pace: {
				on: lastDayOf(projectedMonth),
				minor: targetMinor,
				reachedIn: projectedMonth,
			},
		};
	const minor = Math.min(
		targetMinor,
		goal.progressMinor + Math.max(0, paceMinor) * months,
	);
	return { ...ahead, pace: { on: targetDate, minor, reachedIn: null } };
}

/** "On the way to 31 Mar 2027", "So far", or "How it went" once it ended. */
export function chartTitle(goal: GoalItem, f: GoalFormats): string {
	if (goal.state !== "active") return CHART_TEXT.ended;
	const { date } = chartAhead(goal, f.today);
	return date === null ?
			CHART_TEXT.soFar
		:	`On the way to ${formatDateYear(date, f)}`;
}

/** The chart's lines in words: its key, and together its name for a screen reader. A line that
 * is not drawn is `null`. */
export type ChartKey = {
	saved: string;
	takes: string | null;
	pace: string | null;
};

export function chartKey(goal: GoalItem, f: GoalFormats): ChartKey {
	const { date, pace } = chartAhead(goal, f.today);
	const paceText = () => {
		if (pace === null) return null;
		if (pace.reachedIn === null)
			return `At your pace, ${moneyOf(pace.minor, f)} by then`;
		const when = formatMonth(pace.reachedIn, f, "short");
		return `At your pace, reached ${date === null ? "about" : "in"} ${when}`;
	};
	return {
		saved: `Saved so far, ${moneyOf(goal.progressMinor, f)}`,
		takes:
			date === null ? null : (
				`What it takes, ${moneyOf(goal.targetMinor, f)} by ${formatShortDate(date, f)}`
			),
		pace: paceText(),
	};
}

/** The key as one text: "Saved so far, ₹5,000.00. What it takes, …". */
export const chartLabel = ({ saved, takes, pace }: ChartKey): string =>
	[saved, takes, pace]
		.filter((line) => line !== null)
		.map((line) => `${line}.`)
		.join(" ");

/** What a Transaction adds to its Goal; a withdrawal takes away. */
const signed = ({ type, amountMinor }: Moved): number =>
	type === "goal_contribution" ? amountMinor : -amountMinor;

const oldestFirst = (rows: readonly Moved[]): Moved[] =>
	[...rows].sort((a, b) => compareCodeUnits(a.occurredOn, b.occurredOn));

/** A point of the plot: shares of its width from the left and of its height from the top. */
export type Point = { x: number; y: number };

/** Everything the plot draws, as shares of its size. */
export type ProgressPath = {
	/** The corners of the solid line: what was saved at the end of each day with a change. */
	steps: Point[];
	/** Where the solid line ends: today, with what is saved. */
	now: Point;
	/** Zero, and the highest amount: the two hairlines. */
	zero: number;
	top: number;
	/** Where the dashed line ends, the target on its date; and the dotted one. */
	takes: Point | null;
	pace: Point | null;
	/** The target, where something still leads to it. */
	target: Point | null;
	/** The names under the plot's two ends. */
	fromText: string;
	endText: string;
	/** Whether the plot goes past today, which then has its own mark. */
	hasAhead: boolean;
};

/**
 * The plot of a Goal's progress from its Transactions, given in any order. It starts on the
 * first day of the month the Goal was created in, or of its first Transaction's when that is
 * earlier.
 */
export function progressPath(
	goal: GoalItem,
	rows: readonly Moved[],
	f: GoalFormats,
): ProgressPath {
	const { today } = f;
	const { end, date, pace } = chartAhead(goal, today);
	const totals = new Map<string, number>();
	let total = 0;
	for (const row of oldestFirst(rows)) {
		total += signed(row);
		totals.set(row.occurredOn, total);
	}
	const days = [...totals];
	const created = createdMonth(goal.createdAt, f.timezone);
	const first = days[0] && monthOf(days[0][0]);
	const from = first !== undefined && first < created ? first : created;
	const axis = axisOf(firstDayOf(from), end);

	const amounts = [...totals.values(), goal.progressMinor];
	const aim =
		goal.state === "active" ? goal.targetMinor : (goal.completedMinor ?? 0);
	const high = Math.max(1, aim, ...amounts);
	// A withdrawal dated before the money it took came in leaves a day below zero.
	const low = Math.min(0, ...amounts);
	const y = (minor: number) => 1 - (minor - low) / ((high - low) * HEADROOM);
	const at = (on: string, minor: number): Point => ({
		x: axis.place(on),
		y: y(minor),
	});

	// Without a date the end is a month the pace leads to, not a day.
	const aheadText = () =>
		date === null ?
			formatMonth(monthOf(end), f, "short")
		:	formatDateYear(date, f);
	return {
		steps: days.map(([on, minor]) => at(on, minor)),
		now: at(today, goal.progressMinor),
		zero: y(0),
		top: y(high),
		takes: date === null ? null : at(date, goal.targetMinor),
		pace: pace === null ? null : at(pace.on, pace.minor),
		target: end === today ? null : at(end, goal.targetMinor),
		fromText: formatMonth(from, f, "short"),
		endText: end === today ? CHART_TEXT.today : aheadText(),
		hasAhead: end !== today,
	};
}

/** View as table's rows (NFR-5): each month with a change, newest first, with what went in,
 * what came out and what was saved at its end. */
export function progressRows(
	rows: readonly Moved[],
	f: GoalFormats,
): FigureTableRow[] {
	const months = new Map<Month, { added: number; takenOut: number }>();
	for (const row of oldestFirst(rows)) {
		const month = monthOf(row.occurredOn);
		const sums = months.get(month) ?? { added: 0, takenOut: 0 };
		if (row.type === "goal_contribution") sums.added += row.amountMinor;
		else sums.takenOut += row.amountMinor;
		months.set(month, sums);
	}
	const orNone = (minor: number) => (minor === 0 ? "—" : moneyOf(minor, f));
	let total = 0;
	return [...months]
		.map(([month, { added, takenOut }]) => {
			total += added - takenOut;
			return {
				key: month,
				head: formatMonth(month, f, "short"),
				cells: [orNone(added), orNone(takenOut), moneyOf(total, f)],
			};
		})
		.reverse();
}
