import { rowsPagePath } from "@/lib/api/pages";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";

/** The list and a create (F05 section 11). */
export const SUBSCRIPTIONS_PATH = "/api/subscriptions";

/** One Subscription's change and delete. */
export function subscriptionPath(id: string): string {
	return `${SUBSCRIPTIONS_PATH}/${encodeURIComponent(id)}`;
}

/** Skipping a due date (BR-F05-26). */
export function skipsPath(id: string): string {
	return `${subscriptionPath(id)}/skips`;
}

/** Bringing a skipped date back (BR-F05-27). */
export function skipPath(id: string, dueOn: string): string {
	return `${skipsPath(id)}/${encodeURIComponent(dueOn)}`;
}

/** Each month from `from` to `to`, charged and expected (BR-F05-36). */
export function monthsPath(from: Month, to: Month): string {
	return `${SUBSCRIPTIONS_PATH}/months?from=${from}&to=${to}`;
}

/** The charges dated in `month`, deleted Subscriptions' included (BR-F05-38). */
export function monthChargesPath(month: Month, cursor: string | null): string {
	return rowsPagePath(
		[`from=${firstDayOf(month)}`, `to=${lastDayOf(month)}`, "src=subscription"],
		cursor,
	);
}

/** One Subscription's linked charges, for its timeline and the dialogs' previews. */
export function subscriptionChargesPath(id: string, cursor: string | null): string {
	return rowsPagePath([`sub=${encodeURIComponent(id)}`], cursor);
}

/** The expenses that may already hold a Subscription's past charges (BR-F05-04): `q` is the
 * name as F03 searches it. */
export function duplicatesPath(
	q: string,
	from: string,
	to: string,
	cursor: string | null,
): string {
	return rowsPagePath(
		[`from=${from}`, `to=${to}`, "type=expense", `q=${encodeURIComponent(q)}`],
		cursor,
	);
}
