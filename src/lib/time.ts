import { tz } from "@date-fns/tz";
import {
	addDays,
	addMonths,
	differenceInCalendarDays,
	format,
	getDay,
	isValid,
	parse,
	startOfDay,
	subMonths,
} from "date-fns";

const UTC = tz("UTC");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const readDate = (date: string) =>
	parse(date, "yyyy-MM-dd", new Date(0), { in: UTC });
const writeDate = (date: Date) => format(date, "yyyy-MM-dd", { in: UTC });

/** The calendar date of `now` in `timezone`, as `YYYY-MM-DD` (TIME-5). `now` is an instant,
 * normally the request clock (BR-P2-43); the date is read in the zone, never from the
 * machine's own zone (TIME-10). */
export function todayIn(timezone: string, now: Date): string {
	return format(now, "yyyy-MM-dd", { in: tz(timezone) });
}

/** The UTC calendar date of `now`, as `YYYY-MM-DD`. */
export function utcDate(now: Date): string {
	return todayIn("UTC", now);
}

/** Whether `text` is a real calendar date written exactly as `YYYY-MM-DD`: the pattern fixes the
 * shape, and date-fns' strict parse refuses days a month does not have. */
export function isIsoDate(text: string): boolean {
	if (!ISO_DATE.test(text)) return false;
	return isValid(readDate(text));
}

/** The calendar date `days` after `date` (before it when negative), as `YYYY-MM-DD`. Dates are
 * read and written in UTC, so the machine's zone never moves them (TIME-10). */
export function shiftDays(date: string, days: number): string {
	return writeDate(addDays(readDate(date), days, { in: UTC }));
}

/** The weekday of `date`: 0 for Sunday to 6 for Saturday. Read in UTC, so the machine's zone
 * never moves it (TIME-10). */
export function weekdayIndex(date: string): number {
	return getDay(readDate(date), { in: UTC });
}

/** How many calendar days run from `from` to `to`, both counted: 1 for the same day, 16 for
 * 5 Oct to 20 Oct. */
export function daysInRange(from: string, to: string): number {
	return differenceInCalendarDays(readDate(to), readDate(from), { in: UTC }) + 1;
}

/** Counts calendar days from `from`: 0 for the day itself, 1 for the next, below zero before it.
 * It reads `from` once, for a caller that places many dates against one, as a chart does. */
export function daysAfter(from: string): (date: string) => number {
	const start = readDate(from);
	return (date) => differenceInCalendarDays(readDate(date), start, { in: UTC });
}

/** The calendar date `months` before `date`, as `YYYY-MM-DD`. A day the earlier month lacks
 * clamps to its last day, as date-fns `subMonths` does: 2026-05-31 minus 3 months is
 * 2026-02-28 (BR-F03-62). */
export function monthsBefore(date: string, months: number): string {
	return writeDate(subMonths(readDate(date), months, { in: UTC }));
}

/** The calendar date `months` after `date` (before it when negative), as `YYYY-MM-DD`. A day
 * the later month lacks clamps to its last day, as date-fns `addMonths` does: 2026-01-31 plus
 * 1 month is 2026-02-28, and plus 2 months 2026-03-31 (BR-F05-01). */
export function shiftMonths(date: string, months: number): string {
	return writeDate(addMonths(readDate(date), months, { in: UTC }));
}

/** Milliseconds from `now` to the next midnight in `timezone`. A day with a clock change is 23
 * or 25 hours long, and midnight is where that zone puts it. */
export function msUntilMidnight(now: Date, timezone: string): number {
	const zone = tz(timezone);
	const next = startOfDay(addDays(now, 1, { in: zone }), { in: zone });
	return next.getTime() - now.getTime();
}
