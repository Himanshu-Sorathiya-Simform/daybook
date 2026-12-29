import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useOnce } from "@/hooks/useOnce";
import type { GoalItem } from "@/lib/goals/answers";
import { CONFLICT_TEXT, type ConflictFields } from "../lib/conflict";
import type { Confirmed } from "../lib/notices";
import { refreshAfterGoalWrite } from "../lib/refresh";
import { readGoalWriteError } from "../lib/write-errors";

/** One write of a dialog. */
export type GoalAttempt = {
	/** Sends it with a new key: against `current` when it follows a conflict, else against the
	 * Goal as the dialog opened. Answers what to confirm. */
	send: (current: GoalItem | null) => Promise<Confirmed>;
	/** What it would leave of the Goal saved now, for the conflict view. */
	over: (current: GoalItem) => ConflictFields;
};

/** What the conflict view shows, and what its buttons do. */
export type GoalConflict = {
	current: GoalItem;
	yours: ConflictFields;
	/** What Keep mine does, under the table. */
	line: string | null;
	/** An Undo that deletes: "Delete anyway" and "Keep it". */
	isDelete: boolean;
	onKeepMine: () => void;
	onKeepTheirs: () => void;
	/** Closing it without a choice. */
	onClose: () => void;
};

export type GoalWriteOptions = {
	onClose: () => void;
	onSaved: (confirmed: Confirmed) => void;
	/** A 422's messages, by path. Answers the first that no box of the dialog takes. */
	onFields: (fields: Record<string, string>) => string | null;
};

/**
 * What every Goal dialog does with a write (F06 sections 6 to 8): one at a time, also when
 * pressed twice in a frame (D-575). A confirmed one reports itself and closes the dialog. A
 * refusal keeps it open: messages under its boxes, or its own line, `failure`. A 404 says the
 * Goal was deleted on another device and reads the page again. A 409 is `conflict`: Keep mine
 * sends the same write against the saved Goal, Keep theirs reads the page again and closes the
 * dialog, and closing the view goes back to it.
 */
export function useGoalWrite({ onClose, onSaved, onFields }: GoalWriteOptions) {
	const queryClient = useQueryClient();
	const sending = useOnce();
	const [failure, setFailure] = useState<string | null>(null);
	const [refused, setRefused] = useState<{
		attempt: GoalAttempt;
		current: GoalItem;
	} | null>(null);

	const refuse = async (error: unknown, attempt: GoalAttempt) => {
		const outcome = readGoalWriteError(error);
		if (outcome.kind === "conflict") {
			setRefused({ attempt, current: outcome.current });
			return;
		}
		// Any other refusal shows where the write started.
		setRefused(null);
		if (outcome.kind === "fields") setFailure(onFields(outcome.fields));
		else if (outcome.kind !== "handled") setFailure(outcome.message);
		if (outcome.kind === "gone")
			await refreshAfterGoalWrite(queryClient, {
				goals: "count",
				rows: "goal",
			});
	};

	const submit = async (attempt: GoalAttempt, current: GoalItem | null = null) => {
		const request = sending.run(() => attempt.send(current));
		if (request === null) return;
		setFailure(null);
		try {
			onSaved(await request);
			onClose();
		} catch (error) {
			await refuse(error, attempt);
		}
	};

	const conflict: GoalConflict | null =
		refused === null ? null : (
			{
				current: refused.current,
				yours: refused.attempt.over(refused.current),
				line: CONFLICT_TEXT.writeLine,
				isDelete: false,
				onKeepMine: () => void submit(refused.attempt, refused.current),
				onKeepTheirs: () => {
					void refreshAfterGoalWrite(queryClient, {
						goals: "state",
						rows: "none",
					});
					onClose();
				},
				onClose: () => setRefused(null),
			}
		);

	return {
		submit: (attempt: GoalAttempt) => submit(attempt),
		failure,
		clearFailure: () => setFailure(null),
		conflict,
	};
}
