import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useOnce } from "@/hooks/useOnce";
import type { GoalItem } from "@/lib/goals/answers";
import { WRITE_TEXT } from "../lib/messages";
import { CONFLICT_TEXT, type ConflictFields } from "../lib/conflict";
import type { Confirmed } from "../lib/notices";
import { refreshAfterGoalWrite } from "../lib/refresh";
import { readGoalWriteError } from "../lib/write-errors";

/** One write of a dialog. `Saved` is what it reports once confirmed: for a choice of editable
 * Goals, which has no notice, nothing. */
export type GoalAttempt<Saved = Confirmed> = {
	/** Sends it with a new key: against `current` when it follows a conflict, else against the
	 * Goal as the dialog opened. Answers what to confirm. */
	send: (current: GoalItem | null) => Promise<Saved>;
	/** What it would leave of the Goal saved now, for the conflict view. */
	over: (current: GoalItem) => ConflictFields;
	/** It deletes the Goal, so the conflict view asks that. */
	isDelete?: boolean;
};

/** What the conflict view shows, and what its buttons do. */
export type GoalConflict = {
	current: GoalItem;
	yours: ConflictFields;
	/** What Keep mine does, under the table. */
	line: string | null;
	/** A delete, or an Undo that is one: "Delete anyway" and "Keep it". */
	isDelete: boolean;
	/** The line over the table for a delete the user chose, in place of an Undo's. */
	deleteIntro?: string;
	onKeepMine: () => void;
	onKeepTheirs: () => void;
	/** Closing it without a choice. */
	onClose: () => void;
};

export type GoalWriteOptions<Saved = Confirmed> = {
	onClose: () => void;
	onSaved: (saved: Saved) => void;
	/** A 422's messages, by path. Answers the first that no box of the dialog takes. */
	onFields: (fields: Record<string, string>) => string | null;
	/** An earlier try of this dialog was saved (D-708): the next one needs new ids. */
	onRepeat?: () => void;
	/** The server found no free place (403): the popover that makes room opens (BR-F06-30). The
	 * page has read the Goals again by then. */
	onLimit?: () => void;
	/** Where a refusal's line goes for a write with no dialog, in place of `failure`. */
	onFailure?: (message: string) => void;
	/** What to say when no answer came, in place of "The Goal could not be saved. …". */
	failedText?: string;
};

/**
 * What every Goal dialog does with a write (F06 sections 6 to 8): one at a time, also when
 * pressed twice in a frame (D-575). A confirmed one reports itself and closes the dialog. A
 * refusal keeps it open: messages under its boxes, or its own line, `failure`. A 404 says the
 * Goal was deleted on another device. That, and any refusal that means the page is behind, reads
 * it again; a 403 at the limit does so and opens the popover. A 409 is `conflict`: Keep mine
 * sends the same write against the saved Goal, Keep theirs reads the page again and closes the
 * dialog, and closing the view goes back to it.
 */
export function useGoalWrite<Saved = Confirmed>({
	onClose,
	onSaved,
	onFields,
	onRepeat,
	onLimit,
	onFailure,
	failedText,
}: GoalWriteOptions<Saved>) {
	const queryClient = useQueryClient();
	const sending = useOnce();
	const [failure, setFailure] = useState<string | null>(null);
	const [refused, setRefused] = useState<{
		attempt: GoalAttempt<Saved>;
		current: GoalItem;
	} | null>(null);

	const say = (message: string | null) => {
		if (message !== null && onFailure) onFailure(message);
		else setFailure(message);
	};

	const refuse = async (error: unknown, attempt: GoalAttempt<Saved>) => {
		const outcome = readGoalWriteError(error, failedText);
		if (outcome.kind === "conflict") {
			setRefused({ attempt, current: outcome.current });
			return;
		}
		// Any other refusal shows where the write started.
		setRefused(null);
		if (outcome.kind === "limit" && onLimit) {
			await refreshAfterGoalWrite(queryClient, {
				goals: "count",
				rows: "none",
			});
			onLimit();
			return;
		}
		if (outcome.kind === "fields") say(onFields(outcome.fields));
		else if (outcome.kind === "repeat" && onRepeat) {
			onRepeat();
			say(WRITE_TEXT.earlierSaved);
		} else if (outcome.kind !== "handled") say(outcome.message);
		// The page checks with the server's own rules, so a refusal of what it let through means
		// that it is behind: money moved, or a Goal ended or was deleted elsewhere.
		const isGone = outcome.kind === "gone";
		const isStale =
			isGone
			|| outcome.kind === "fields"
			|| outcome.kind === "repeat"
			|| (outcome.kind === "line" && outcome.isStale);
		if (isStale)
			await refreshAfterGoalWrite(queryClient, {
				goals: isGone ? "count" : "state",
				rows: isGone ? "goal" : "expense",
			});
	};

	const submit = async (
		attempt: GoalAttempt<Saved>,
		current: GoalItem | null = null,
	) => {
		const request = sending.run(() => attempt.send(current));
		if (request === null) return;
		setFailure(null);
		try {
			onSaved(await request);
			setRefused(null);
			onClose();
		} catch (error) {
			await refuse(error, attempt);
		}
	};

	const isDelete = refused?.attempt.isDelete === true;
	const conflict: GoalConflict | null =
		refused === null ? null : (
			{
				current: refused.current,
				yours: refused.attempt.over(refused.current),
				line: isDelete ? null : CONFLICT_TEXT.writeLine,
				isDelete,
				...(isDelete ?
					{ deleteIntro: CONFLICT_TEXT.chosenDeleteIntro }
				:	{}),
				onKeepMine: () => void submit(refused.attempt, refused.current),
				onKeepTheirs: () => {
					void refreshAfterGoalWrite(queryClient, {
						goals: "state",
						rows: "none",
					});
					setRefused(null);
					onClose();
				},
				onClose: () => setRefused(null),
			}
		);

	return {
		submit: (attempt: GoalAttempt<Saved>) => submit(attempt),
		failure,
		clearFailure: () => setFailure(null),
		conflict,
	};
}
