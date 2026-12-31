import { ApiRequestError } from "@/lib/api/client";
import { isHandled, reasonOf } from "@/lib/api/refusals";
import type { GoalItem } from "@/lib/goals/answers";
import { stateRefusal } from "@/lib/goals/changes";
import { GOAL_MESSAGES } from "@/lib/goals/messages";
import type { GoalStateInput } from "@/lib/goals/schemas";
import { WRITE_TEXT } from "./messages";

/** What a refused write of a dialog means for it (F06 sections 7 and 8). `fields` keeps the
 * server's paths: each dialog knows which of its boxes a path belongs to. */
export type GoalWriteOutcome =
	/** 422 with messages under fields. */
	| { kind: "fields"; fields: Record<string, string> }
	/** The dialog's own line: it stays open with its values. `isStale` is whether the page shows
	 * something that has changed since, such as a Goal that was completed. */
	| { kind: "line"; message: string; isStale: boolean }
	/** 403 at the limit of active Goals: the popover that makes room (BR-F06-30). */
	| { kind: "limit"; message: string }
	/** 409 `id_conflict`: an earlier try got through, and what it named was changed since (D-708). */
	| { kind: "repeat"; message: string }
	/** 409 with the Goal as it is saved now: the conflict view (BR-F06-29). */
	| { kind: "conflict"; current: GoalItem }
	/** 404, or 422 `parent_missing`: the Goal, or the one money moves to, was deleted on another
	 * device. */
	| { kind: "gone"; message: string }
	/** A 401 or `profile_required`, which the app already answers (STATE-4). */
	| { kind: "handled" };

/** The Goal a 409 carries, when it has the shape of one. */
function currentGoal(error: ApiRequestError): GoalItem | null {
	const current = error.details["current"] as Partial<GoalItem> | undefined;
	const isGoal =
		typeof current?.id === "string"
		&& typeof current.version === "number"
		&& typeof current.name === "string"
		&& typeof current.targetMinor === "number"
		&& typeof current.state === "string";
	return isGoal ? (current as GoalItem) : null;
}

/** The server's own words, or `otherwise` when it gave none worth showing: no answer, a 5xx, or
 * one the client cannot read. */
const wordsOf = (error: ApiRequestError, otherwise: string) =>
	(error.status === null ? null : reasonOf(error, error.status)) ?? otherwise;

/** The answer to a repeated request held what an earlier press wrote, with other values (D-708). */
export class EarlierTryError extends Error {}

/** A write that would be refused as things are now: the dialog's own line, and the page is behind. */
export class RefusedError extends Error {}

/** The change a state request asks for, and the Goal it was sent for. */
type StateSent = { goal: GoalItem; body: GoalStateInput; limit: number | null };

/**
 * What a refused state change means before any dialog hears of it (BR-F06-29). A 409 shows the
 * conflict view only when the change can still be made on the saved Goal; else it says why not,
 * as "Vacation is already archived." A Goal that is as asked, with the money still in it, is done:
 * an earlier press got through without an answer, or another device did the same. It is returned.
 * Everything else is thrown on.
 */
export function readStateError(
	error: unknown,
	{ goal, body, limit }: StateSent,
): GoalItem {
	const current =
		error instanceof ApiRequestError && error.code === "version_conflict" ?
			currentGoal(error)
		:	null;
	if (current === null) throw error;
	const isDone =
		current.state === body.state
		&& body.money === undefined
		&& current.progressMinor === goal.progressMinor;
	if (isDone) return current;
	const refusal = stateRefusal(current, body.state, limit);
	throw refusal === null ? error : new RefusedError(refusal.message);
}

/**
 * What a refused write from a dialog shows. No answer, a 5xx or one without words is "The Goal
 * could not be saved. … Your changes are still here.", or `failed`. A currency that no
 * longer matches, a 429 and any other refusal show the server's own message. Any other error is a
 * bug, and is thrown on.
 */
export function readGoalWriteError(
	error: unknown,
	failed: string = WRITE_TEXT.failed,
): GoalWriteOutcome {
	if (error instanceof EarlierTryError)
		return { kind: "repeat", message: WRITE_TEXT.earlierSaved };
	if (error instanceof RefusedError)
		return { kind: "line", message: error.message, isStale: true };
	if (!(error instanceof ApiRequestError)) throw error;
	if (isHandled(error)) return { kind: "handled" };
	if (error.status === 404 || error.code === "parent_missing")
		return { kind: "gone", message: GOAL_MESSAGES.notFound };
	const current = error.code === "version_conflict" ? currentGoal(error) : null;
	if (current) return { kind: "conflict", current };
	if (error.status === 422 && Object.keys(error.fields).length > 0)
		return { kind: "fields", fields: error.fields };
	const message = wordsOf(error, failed);
	if (error.code === "premium_required") return { kind: "limit", message };
	if (error.code === "id_conflict") return { kind: "repeat", message };
	return {
		kind: "line",
		message,
		isStale: error.status === 422 || error.code === "has_dependents",
	};
}

/** What a refused Undo means: it has no dialog, so the notice reads why (BR-F06-31). `isStale`
 * is whether the page shows something that has changed since, and must read again. */
export type GoalUndoOutcome =
	| { kind: "conflict"; current: GoalItem }
	| { kind: "failed"; message: string; isStale: boolean }
	| { kind: "handled" };

/**
 * A refused Undo. A 422 of any kind is "This change can't be undone any more." A 409 opens the
 * conflict view when it carries a Goal; a Goal that has other Transactions now says so in the
 * server's words, and any other, such as an opening amount that was edited, that it was changed.
 */
export function readGoalUndoError(error: unknown): GoalUndoOutcome {
	if (!(error instanceof ApiRequestError)) throw error;
	const failed = (message: string, isStale: boolean): GoalUndoOutcome => ({
		kind: "failed",
		message,
		isStale,
	});
	if (isHandled(error)) return { kind: "handled" };
	if (error.status === 404) return failed(GOAL_MESSAGES.notFound, true);
	if (error.code === "version_conflict") {
		const current = currentGoal(error);
		return current ?
				{ kind: "conflict", current }
			:	failed(WRITE_TEXT.undoChanged, true);
	}
	if (error.status === 422) return failed(GOAL_MESSAGES.cannotUndo, true);
	return failed(
		wordsOf(error, WRITE_TEXT.undoFailed),
		error.code === "has_dependents",
	);
}
