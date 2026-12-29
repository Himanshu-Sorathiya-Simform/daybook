import {
	addToEndedMessage,
	alreadyInStateMessage,
	belowTargetMessage,
	lockedMessage,
	reopenFirstMessage,
	reopenToEditMessage,
	rowsFixedMessage,
} from "./messages";
import type { GoalRecord, GoalState } from "./model";

/** Who may write what to a Goal, and which state changes it takes (BR-F06-07 to BR-F06-11,
 * D-678). The server judges with these under the Goal's lock, and the page offers only what
 * they allow. */

type Judged = Pick<GoalRecord, "name" | "state"> & { locked: boolean };

export type GoalAccepts = {
	contribution: boolean;
	/** A new withdrawal on its own. A locked Goal's money leaves only as part of Archive. */
	withdrawal: boolean;
	/** An edit or delete of one of its Transactions. */
	rowChange: boolean;
	edit: boolean;
	/** Complete also needs the target reached (BR-F06-07). */
	complete: boolean;
	archive: boolean;
	/** Reopen also needs a free slot (BR-F06-09). */
	reopen: boolean;
};

/** What a Goal accepts by its state and lock (BR-F06-11's table). Any Goal can be deleted. */
export function goalAccepts({
	state,
	locked,
}: Pick<Judged, "state" | "locked">): GoalAccepts {
	const active = state === "active";
	const open = active && !locked;
	return {
		contribution: open,
		withdrawal: open || !active,
		rowChange: open,
		edit: open,
		complete: open,
		archive: active,
		reopen: !active,
	};
}

export type GoalWrite = "contribution" | "withdrawal" | "rowChange" | "edit";

/** Why a write is refused, as 422 `goal_read_only`'s message, or `null` when the Goal takes it
 * (BR-F06-11). `limit` names how many Goals stay editable; a Goal is only ever locked by one. */
export function writeRefusal(
	goal: Judged,
	write: GoalWrite,
	limit: number | null,
): string | null {
	if (goalAccepts(goal)[write]) return null;
	const { name, state } = goal;
	if (state === "active") return lockedMessage(name, limit as number);
	if (write === "edit") return reopenToEditMessage(name);
	return write === "contribution" ?
			addToEndedMessage(name, state)
		:	rowsFixedMessage(name, state);
}

export type StateRefusal = {
	/** `validation_failed` names the field `state`. */
	code: "validation_failed" | "goal_read_only" | "goal_not_reached";
	message: string;
};

/**
 * Why a change to `to` is refused, or `null` (BR-F06-07 to BR-F06-10), in this order: a
 * transition the table does not have, one to the current state included; a locked Goal, which
 * can only be archived; a Goal below its target, which can't be completed. A Reopen's free slot
 * is the caller's to count.
 */
export function stateRefusal(
	goal: Judged & Pick<GoalRecord, "targetMinor"> & { progressMinor: number },
	to: GoalState,
	limit: number | null,
): StateRefusal | null {
	const { name, state } = goal;
	if (state === to) {
		return {
			code: "validation_failed",
			message: alreadyInStateMessage(name, state),
		};
	}
	if (to === "active") return null;
	if (state !== "active")
		return { code: "validation_failed", message: reopenFirstMessage(name) };
	if (to === "archived") return null;
	if (goal.locked)
		return {
			code: "goal_read_only",
			message: lockedMessage(name, limit as number),
		};
	return goal.progressMinor < goal.targetMinor ?
			{ code: "goal_not_reached", message: belowTargetMessage(name) }
		:	null;
}

/** When a Goal ended (BR-F06-10): `changedAt`, but not after the request clock and not before
 * the Goal was created. The creation wins when a fast device clock put it ahead of `now`. */
export function endedAt(
	changedAt: string,
	{ createdAt, now }: { createdAt: string; now: Date },
): string {
	const latest = Math.min(new Date(changedAt).getTime(), now.getTime());
	return new Date(Math.max(latest, new Date(createdAt).getTime())).toISOString();
}
