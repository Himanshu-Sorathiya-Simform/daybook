import { monthsBefore, shiftDays } from "@/lib/time";

/** The first day with prices, and the earliest a range may start (BR-F07-01). */
export const ORIGIN_DATE = "2020-01-01";

/** The trailing ranges, in the order of their buttons (F07, BR-F07-15). Each ends today. */
export const RANGES = ["1m", "3m", "6m", "ytd", "1y", "all"] as const;
export type Range = (typeof RANGES)[number];

export const DEFAULT_RANGE: Range = "1y";

/** Both days are counted. */
export type DateRange = { from: string; to: string };

/** What a request or the page's URL asks for: a trailing range, or two days. */
export type DatesChoice = { range: Range } | DateRange;

const MONTHS = { "1m": 1, "3m": 3, "6m": 6, "1y": 12 } as const;

function firstDay(range: Range, today: string, firstTrade: string | null): string {
	if (range === "all") return firstTrade ?? today;
	if (range === "ytd") return `${today.slice(0, 4)}-01-01`;
	return shiftDays(monthsBefore(today, MONTHS[range]), 1);
}

/**
 * The days a choice covers (BR-F07-15). A trailing range starts the day after the same day one
 * period ago, with a day the earlier month lacks clamped to its last, so its start value is the
 * close one period before today. `all` starts on the first trade, or today without one.
 *
 * Of two days, an end after today counts as today and a start before the origin as the origin.
 * Null when the start is then after the end, which no range is.
 */
export function resolveDates(
	choice: DatesChoice,
	today: string,
	firstTrade: string | null,
): DateRange | null {
	if ("range" in choice)
		return { from: firstDay(choice.range, today, firstTrade), to: today };
	const from = choice.from < ORIGIN_DATE ? ORIGIN_DATE : choice.from;
	const to = choice.to > today ? today : choice.to;
	return from > to ? null : { from, to };
}
