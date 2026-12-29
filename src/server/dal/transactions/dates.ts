import "server-only";
import { uuidV7Time } from "@/lib/ids";
import { shiftDays, todayIn } from "@/lib/time";
import { TRANSACTION_MESSAGES as M } from "@/lib/transactions/schemas";
import { ApiError } from "../../api/errors";
import type { ProfiledContext } from "../context";

/** How far a client's clock may run ahead of the request clock: 5 minutes (TIME-7,
 * BR-F03-09, BR-P2-20). */
export const CLOCK_SLACK_MS = 5 * 60 * 1000;

/** How many days before its recording date a user may date a Transaction (TIME-7). */
export const WINDOW_DAYS = 10;

/** Whether `instant` is past `limit` plus the clock slack. Both are compared as instants. */
export function pastSlack(instant: string | Date, limit: string | Date): boolean {
	return new Date(instant).getTime() > new Date(limit).getTime() + CLOCK_SLACK_MS;
}

export type EntryWindow = { firstOn: string; lastOn: string };

/** The entry window of a row recorded at `createdAt` (TIME-7, BR-F03-08): its recording date,
 * `createdAt` in the profile zone, and the 10 days before it, inclusive: 11 dates. An edit uses
 * the same anchor, read in the current zone (BR-F03-11). */
export function entryWindow(createdAt: string, timezone: string): EntryWindow {
	const lastOn = todayIn(timezone, new Date(createdAt));
	return { firstOn: shiftDays(lastOn, -WINDOW_DAYS), lastOn };
}

/** Whether `occurredOn` lies in `window`, both ends included. */
export function inWindow(
	occurredOn: string,
	{ firstOn, lastOn }: EntryWindow,
): boolean {
	return occurredOn >= firstOn && occurredOn <= lastOn;
}

/** When a new Transaction happened and was recorded, and the client ids the request names, by
 * their paths. */
export type EntryDates = {
	ids: Record<string, string>;
	occurredAt: string;
	occurredOn: string;
	createdAt: string;
};

/**
 * The date checks of a create, in F03 section 11's step 4 (TIME-7, BR-F03-08, BR-F03-09,
 * BR-P2-20; D-484, D-494). The schema has already checked that `occurredOn` fits `occurredAt`.
 * 1. An id's time may run at most 5 minutes past the request clock, and `occurredAt` at most
 *    5 minutes past both the request clock and `createdAt`: 422 `validation_failed` on each.
 * 2. `createdAt` may run at most 5 minutes ahead of the request clock: `date_out_of_window`.
 * 3. `occurredOn` lies in the window of `createdAt`: `date_out_of_window`, with the window.
 * F06's money requests share them; `at` is where the fields sit in a larger body, such as
 * `opening.`.
 */
export function requireEntryDates(
	ctx: ProfiledContext,
	{ ids, occurredAt, occurredOn, createdAt }: EntryDates,
	at = "",
): void {
	const fields: Record<string, string> = {};
	for (const [path, id] of Object.entries(ids)) {
		if (pastSlack(new Date(uuidV7Time(id)), ctx.now))
			fields[at + path] = M.idInFuture;
	}
	if (pastSlack(occurredAt, createdAt) || pastSlack(occurredAt, ctx.now))
		fields[`${at}occurredAt`] = M.timeInFuture;
	if (Object.keys(fields).length > 0)
		throw new ApiError("validation_failed", { fields });

	if (pastSlack(createdAt, ctx.now)) {
		throw new ApiError("date_out_of_window", {
			fields: { [`${at}createdAt`]: M.createdAtInFuture },
		});
	}
	const window = entryWindow(createdAt, ctx.profile.timezone);
	if (!inWindow(occurredOn, window)) {
		throw new ApiError("date_out_of_window", {
			fields: { [`${at}occurredOn`]: M.dateOutOfWindow },
			details: { ...window },
		});
	}
}
