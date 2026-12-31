"use client";

import { Button } from "@/components/actions/Button";
import { FormAlert } from "@/components/feedback/FormAlert";
import { OfflineNote } from "@/components/feedback/OfflineNote";
import { ConfirmDialog } from "@/components/surfaces/ConfirmDialog";
import { useOnline } from "@/hooks/useOnline";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { goalAccepts } from "@/lib/goals/changes";
import { useDeleteGoal } from "../hooks/useDeleteGoal";
import { useGoalTransactions } from "../hooks/useGoalTransactions";
import { useMonthsToGoals } from "../hooks/useMonthsToGoals";
import {
	changedMonths,
	deleteEffects,
	deleteLabel,
	earlierMonthsText,
	type GoalMonth,
	NAMED_MONTHS,
	rowsGoText,
} from "../lib/delete";
import { DELETE_TEXT, FORM_TEXT } from "../lib/messages";
import { savedGoal } from "../lib/money";
import type { MoneyDialogProps } from "./AddMoneyDialog";
import { ConflictDialog } from "./ConflictDialog";
import { WhatChanges } from "./WhatChanges";

export type DeleteGoalDialogProps = MoneyDialogProps & {
	/** "archive it instead": opens Archive on the same Goal. */
	onArchiveInstead: (goal: GoalItem) => void;
};

/** The months a delete changes, and what is unallocated after it (BR-F06-20). */
function Changes({
	goal,
	list,
	formats,
}: Readonly<{ goal: GoalItem; list: GoalList; formats: GoalFormats }>) {
	const rows = useGoalTransactions(goal.id);
	const failed = rows.isError || rows.fetchStatus === "paused";
	const unknown = failed ? null : "loading";
	const months: GoalMonth[] | "loading" | null =
		rows.data ? changedMonths(rows.data) : unknown;
	const known = Array.isArray(months) ? months : [];
	const toGoals = useMonthsToGoals(
		known.slice(0, NAMED_MONTHS).map(({ month }) => month),
		formats.currency,
	);
	const earlier = earlierMonthsText(known.length);
	return (
		<div className="flex flex-col gap-1.5">
			<WhatChanges
				effects={deleteEffects(
					goal,
					months,
					toGoals,
					list.summary.unallocatedAllTimeMinor,
					formats,
				)}
			/>
			{earlier !== null && <p className="text-caption">{earlier}</p>}
		</div>
	);
}

/**
 * "Delete Vacation?" (BR-F06-19, BR-F06-20): how many Transactions go with it, what that changes,
 * and, for an active Goal, Archive instead. The months are only shown: the Goal can be deleted
 * while they load, and when they can't be read. Delete names the number of Transactions; when
 * another device changed it, nothing is deleted and the dialog shows the new one.
 */
export function DeleteGoalDialog({
	goal: opened,
	list,
	formats,
	onClose,
	onSaved,
	onArchiveInstead,
}: Readonly<DeleteGoalDialogProps>) {
	const goal = savedGoal(list, opened);
	const count = goal.transactionCount;
	const hasRows = count > 0;
	const online = useOnline();
	const { confirm, failure, conflict, isPending } = useDeleteGoal({
		goal,
		onClose,
		onSaved,
	});
	return (
		<>
			<ConfirmDialog
				title={DELETE_TEXT.title(goal.name)}
				isOpen
				// It only ever reports closing.
				onOpenChange={onClose}
				cancelLabel={DELETE_TEXT.keep(goal.name)}
				confirmLabel={deleteLabel(goal.name, count)}
				tone="danger"
				isConfirmDisabled={!online}
				isPending={isPending}
				onConfirm={confirm}
			>
				<div className="flex flex-col gap-3">
					{!online && <OfflineNote>{FORM_TEXT.offline}</OfflineNote>}
					{failure && <FormAlert>{failure}</FormAlert>}
					{hasRows ?
						<p className="text-ink">
							<strong className="font-semibold">
								{rowsGoText(count)}
							</strong>
							, so past months change.
						</p>
					:	<p className="text-ink">{DELETE_TEXT.noRows}</p>}
					{hasRows && <Changes {...{ goal, list, formats }} />}
					<p>
						{hasRows && `${DELETE_TEXT.unchanged} `}
						{DELETE_TEXT.noUndo}
						{hasRows && goalAccepts(goal).archive && (
							<>
								{` ${DELETE_TEXT.history} `}
								<Button
									size="sm"
									variant="row"
									className="text-body inline-flex h-auto min-h-0 px-0 align-baseline max-md:min-h-0"
									isDisabled={isPending}
									onPress={() => onArchiveInstead(goal)}
								>
									{DELETE_TEXT.archiveInstead}
								</Button>
								.
							</>
						)}
					</p>
				</div>
			</ConfirmDialog>
			{conflict && (
				<ConflictDialog
					conflict={conflict}
					formats={formats}
					isPending={isPending}
				/>
			)}
		</>
	);
}
