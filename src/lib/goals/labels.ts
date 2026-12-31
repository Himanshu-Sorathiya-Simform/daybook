import { type Formats, moneyOf } from "@/lib/budgets/labels";
import { type Month, monthOf, monthsFrom } from "@/lib/budgets/months";
import { formatMonth } from "@/lib/date-format";

import type { GoalColor, GoalFigures, GoalRecord } from "./model";

/** What a page writes a Goal with: the profile's formats (BR-F06-46), its today (TIME-5) and
 * the zone a Goal's first month is read in. */
export type GoalFormats = Formats & { today: string; timezone: string };

/** The CSS color of a Goal, as a `var()` that follows light and dark mode. */
export function goalColor(color: GoalColor): string {
	return `var(--goal-${color})`;
}

/** A month to reach a target in (BR-F06-34): "March", or "March 2028" from 12 months away,
 * where the name alone would read as an earlier one. */
export function targetMonthName(
	month: Month,
	f: Pick<GoalFormats, "dateLocale" | "today">,
): string {
	const far = monthsFrom(monthOf(f.today), month) >= 12;
	return formatMonth(month, f, far ? "long" : "name");
}

/** "₹6,250.00 a month to make March" for a Goal that must save each month until its date
 * (BR-F06-22, BR-F08-13); `null` for every other one. */
export function requiredLine(
	goal: Pick<GoalRecord, "targetDate">
		& Pick<GoalFigures, "requiredStatus" | "requiredMonthlyMinor">,
	f: GoalFormats,
): string | null {
	const { requiredStatus, requiredMonthlyMinor, targetDate } = goal;
	if (
		requiredStatus !== "monthly"
		|| requiredMonthlyMinor === null
		|| targetDate === null
	)
		return null;
	return `${moneyOf(requiredMonthlyMinor, f)} a month to make ${targetMonthName(monthOf(targetDate), f)}`;
}

/** "This is more than your unallocated savings of ₹89,363.00. You can still save it." when
 * `addedMinor` is more than is unallocated, else `null` (BR-F06-17). It never blocks. Less than
 * nothing unallocated reads as 0.00. */
export function overSavingText(
	addedMinor: number,
	unallocatedMinor: number,
	f: Formats,
): string | null {
	if (addedMinor <= 0 || addedMinor <= unallocatedMinor) return null;
	return `This is more than your unallocated savings of ${moneyOf(Math.max(0, unallocatedMinor), f)}. You can still save it.`;
}
