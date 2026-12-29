import { firstDayOf, type Month, monthOf } from "@/lib/budgets/months";
import { daysAfter } from "@/lib/time";

/** A line of days, from its first to its last, both `YYYY-MM-DD`. */
export type Axis = {
	from: string;
	end: string;
	/** Where a day lies on it, as a share of its length: 0 at the start, 1 at the end. A day
	 * outside it is drawn at the nearer edge. */
	place: (date: string) => number;
};

/**
 * An axis from one day to another. It counts the days to each month once and keeps them, so
 * a chart of a thousand days asks the calendar about its months and not about every day: build
 * one and share it.
 */
export function axisOf(from: string, end: string): Axis {
	const daysTo = daysAfter(from);
	const length = Math.max(1, daysTo(end));
	const toMonth = new Map<Month, number>();
	const place = (date: string) => {
		const month = monthOf(date);
		let before = toMonth.get(month);
		if (before === undefined) {
			before = daysTo(firstDayOf(month));
			toMonth.set(month, before);
		}
		const days = before + Number(date.slice(8)) - 1;
		return Math.min(1, Math.max(0, days / length));
	};
	return { from, end, place };
}

/** A share as CSS and SVG write it, "16.67%". */
export const percentAt = (share: number): string =>
	`${Math.round(share * 10_000) / 100}%`;
