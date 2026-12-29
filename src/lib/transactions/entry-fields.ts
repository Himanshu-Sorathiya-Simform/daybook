import { formatDayHeader, formatShortDate } from "@/lib/date-format";
import { codePointLength, optionalTextSchema } from "@/lib/text";
import { shiftDays } from "@/lib/time";

/** The parts of a new Transaction's Date and Note that every dialog writing one shares: the
 * entry dialog (F03) and a Goal's Add money (F06, BR-F06-24). */

/** The entry window's ends on `today`: today and the 10 days before (BR-F03-08, TIME-7). */
export const WINDOW_DAYS = 10;

/** The first day a new Transaction can take on `today` (BR-F03-08). */
export function windowStart(today: string): string {
	return shiftDays(today, -WINDOW_DAYS);
}

/** What stands under the Date and the Note, and under the calendar (F03 section 8). */
export const ENTRY_FIELD_TEXT = {
	dateHint: "Today or one of the 10 days before.",
	calendarNote:
		"You can choose today or one of the 10 days before. Arrow keys move, Enter picks.",
	noteHint: "Only shown in the details. Line breaks are fine.",
} as const;

/** The date button's words (BR-F03-75): "Today, 2 Nov", "Yesterday, 1 Nov", or F02's day
 * format, "Sat, 31 Oct". */
export function entryDateLabel(
	date: string,
	locale: { today: string; dateLocale: string },
): string {
	if (date === locale.today) return `Today, ${formatShortDate(date, locale)}`;
	if (date === shiftDays(locale.today, -1)) {
		return `Yesterday, ${formatShortDate(date, locale)}`;
	}
	return formatDayHeader(date, locale);
}

/** The longest description and note, in code points, and from how many each shows its count. */
export const TEXT_LIMITS = {
	description: { max: 120, from: 91 },
	note: { max: 500, from: 0 },
} as const;

/** A field's running count (BR-F03-48): the description's from 91 code points, the
 * note's always. The payee's is `payeeCounter`. */
export function counterOf(
	field: keyof typeof TEXT_LIMITS,
	text: string,
): string | undefined {
	const length = codePointLength(text);
	const { max, from } = TEXT_LIMITS[field];
	return length >= from ? `${length} / ${max}` : undefined;
}

/** A note as it is saved: trimmed, or `null` when it is empty (BR-F03-12). */
export const noteSchema = optionalTextSchema({
	max: TEXT_LIMITS.note.max,
	multiline: true,
});
