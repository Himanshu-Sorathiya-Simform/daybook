"use client";

import { GoalMark } from "@/components/data/GoalMark";
import { ConflictView } from "@/components/surfaces/ConflictView";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalConflict } from "../hooks/useGoalWrite";
import { CONFLICT_TEXT, type ConflictRow, conflictRows } from "../lib/conflict";

export type ConflictDialogProps = {
	conflict: GoalConflict;
	formats: GoalFormats;
	/** While Keep mine is on its way. */
	isPending: boolean;
};

/** One version's value, with the icon itself beside its name. */
function Cell({ text, look }: Readonly<ConflictRow["mine"]>) {
	if (!look) return text;
	return (
		<span className="flex flex-wrap items-center gap-2">
			<GoalMark
				{...look}
				size="sm"
			/>
			{text}
		</span>
	);
}

/** The Goal conflict view (BR-F06-29), after a 409 from a dialog, Reopen or an Undo: the user's
 * version beside the one saved now, with a row for the name, the target, the date, the icon and
 * color, and the state. */
export function ConflictDialog({
	conflict,
	formats,
	isPending,
}: Readonly<ConflictDialogProps>) {
	const { current, yours, line, isDelete, deleteIntro } = conflict;
	return (
		<ConflictView
			text={{
				...CONFLICT_TEXT,
				deleteIntro: deleteIntro ?? CONFLICT_TEXT.deleteIntro,
			}}
			rowHeading={CONFLICT_TEXT.field}
			isDelete={isDelete}
			isOpen
			// It only ever reports closing.
			onOpenChange={conflict.onClose}
			rows={conflictRows(yours, current, formats).map((row) => ({
				...row,
				mine: <Cell {...row.mine} />,
				theirs: <Cell {...row.theirs} />,
			}))}
			onKeepMine={conflict.onKeepMine}
			onKeepTheirs={conflict.onKeepTheirs}
			keepMineLine={line ?? undefined}
			isPending={isPending}
			figures
		/>
	);
}
