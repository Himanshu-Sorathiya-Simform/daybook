import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { useAtMidnight } from "@/hooks/useAtMidnight";
import { useOnce } from "@/hooks/useOnce";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { uuidV7 } from "@/lib/ids";
import { CONFLICT_TEXT, withChanges } from "../lib/conflict";
import {
	type Confirmed,
	confirmedNotice,
	type UndoPlan,
	type WriteNotice,
} from "../lib/notices";
import { refreshAfterGoalWrite } from "../lib/refresh";
import { readGoalUndoError } from "../lib/write-errors";
import type { GoalConflict } from "./useGoalWrite";
import { useUndoGoalWrite } from "./useUndoGoalWrite";

/** The notice that shows. `id` tells one from the next. */
export type GoalNotice = WriteNotice & {
	id: number;
	/** Why its Undo failed, in place of its text. */
	failure: string | null;
};

export type GoalNotices = {
	notice: GoalNotice | null;
	/** A confirmed write's notice replaces the one before it. */
	confirm: (write: Confirmed) => void;
	/** A write with no dialog that was refused, or could not be sent: why, with Dismiss. */
	fail: (goalId: string, message: string) => void;
	undo: () => void;
	dismiss: () => void;
	/** Undo has been sent: the notice's buttons rest, and the conflict view's. */
	isUndoing: boolean;
	/** After a 409 on Undo, or `null`. */
	conflict: GoalConflict | null;
};

/** The same Undo against the Goal saved now, for Keep mine. */
const against = (plan: UndoPlan, current: GoalItem): UndoPlan => ({
	...plan,
	body: {
		...plan.body,
		goal: plan.body.goal && { ...plan.body.goal, version: current.version },
	},
});

/**
 * The page's inline notice (BR-F06-31), never a toast, and its Undo. It lasts until Undo,
 * Dismiss, the next write or midnight in the profile's time zone. A refused Undo changes
 * nothing, and the notice reads why; when something had changed elsewhere the page reads again.
 * A 409 with a Goal opens the conflict view: Keep mine undoes the write on the saved Goal, Keep
 * theirs sends nothing and ends the notice, and closing the view leaves both. An answer that
 * comes after the notice was replaced leaves the newer one alone. A write with no dialog that
 * failed reads its reason here too, with Dismiss.
 */
export function useGoalNotice(formats: GoalFormats): GoalNotices {
	const queryClient = useQueryClient();
	const [notice, setNotice] = useState<GoalNotice | null>(null);
	const [refused, setRefused] = useState<{
		id: number;
		plan: UndoPlan;
		current: GoalItem;
	} | null>(null);
	const counter = useRef(0);
	const sending = useOnce();
	const undoing = useUndoGoalWrite();

	// A conflict goes with its notice.
	if (refused !== null && refused.id !== notice?.id) setRefused(null);

	/** Ends the notice `id`, when it is still the one that shows. */
	const end = (id: number) => setNotice((was) => (was?.id === id ? null : was));
	useAtMidnight(notice?.id ?? null, formats.timezone, end);

	const refuse = (error: unknown, id: number, plan: UndoPlan) => {
		const outcome = readGoalUndoError(error);
		if (outcome.kind === "conflict") {
			setRefused({ id, plan, current: outcome.current });
			return;
		}
		setRefused(null);
		if (outcome.kind === "handled") return;
		const { message, isStale } = outcome;
		setNotice((was) =>
			was?.id === id ? { ...was, undo: null, failure: message } : was,
		);
		if (isStale)
			void refreshAfterGoalWrite(queryClient, {
				goals: "count",
				rows: "goal",
			});
	};

	/** Sends `plan`, or after a conflict the same against `current`. A refusal keeps `plan`. */
	const send = (id: number, plan: UndoPlan, current?: GoalItem) => {
		void sending
			.run(() =>
				undoing.mutateAsync({
					plan: current ? against(plan, current) : plan,
					idempotencyKey: uuidV7(),
				}),
			)
			?.then(
				() => end(id),
				(error: unknown) => refuse(error, id, plan),
			);
	};

	const conflictOf = ({
		id,
		plan,
		current,
	}: NonNullable<typeof refused>): GoalConflict => {
		const previous = plan.body.goal?.previous ?? null;
		const isDelete = previous === null;
		const deleteLine =
			plan.body.transactions.length > 0 ? CONFLICT_TEXT.deleteLine : null;
		return {
			current,
			yours: previous === null ? current : withChanges(current, previous),
			line: isDelete ? deleteLine : CONFLICT_TEXT.undoLine,
			isDelete,
			onKeepMine: () => send(id, plan, current),
			onKeepTheirs: () => {
				end(id);
				void refreshAfterGoalWrite(queryClient, {
					goals: "state",
					rows: "none",
				});
			},
			onClose: () => setRefused(null),
		};
	};

	const show = (next: WriteNotice, failure: string | null = null) => {
		counter.current += 1;
		setNotice({ ...next, id: counter.current, failure });
	};

	return {
		notice,
		confirm: (write) => show(confirmedNotice(write, formats)),
		fail: (goalId, message) =>
			show({ goalId, text: message, undo: null }, message),
		undo: () => {
			if (notice?.undo) send(notice.id, notice.undo);
		},
		dismiss: () => setNotice(null),
		isUndoing: undoing.isPending,
		conflict: refused === null ? null : conflictOf(refused),
	};
}
