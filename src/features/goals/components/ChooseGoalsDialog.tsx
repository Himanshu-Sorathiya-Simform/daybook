"use client";

import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import { CheckboxGroup as AriaCheckboxGroup } from "react-aria-components";

import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { cn } from "@/lib/cn";
import type { GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { choiceIssue } from "@/lib/goals/locks";
import { GOAL_MESSAGES } from "@/lib/goals/messages";
import { useChooseGoals } from "../hooks/useChooseGoals";
import { choosable, chooseTitle, editableIds } from "../lib/choose";
import { CHOOSE_TEXT, FORM_TEXT } from "../lib/messages";
import { ChooseGoalRow } from "./ChooseGoalRow";

export type ChooseGoalsDialogProps = {
	list: GoalList;
	formats: GoalFormats;
	onClose: () => void;
};

/**
 * "Choose 3 Goals to keep editable" (BR-F06-40): every active Goal as a checkbox, the ones
 * editable now checked. Save choice rests until exactly that many are. When the Goals are read
 * again the picks stay, less any that ended or was deleted elsewhere (D-711); once nothing is
 * locked any more, it says so instead.
 */
export function ChooseGoalsDialog({
	list,
	formats,
	onClose,
}: Readonly<ChooseGoalsDialogProps>) {
	const goals = choosable(list.items);
	const activeIds = goals.map((goal) => goal.id);
	const [start] = useState(() => ({ goalIds: editableIds(list.items) }));
	// Premium can come back while it is open, and then there is no limit to name.
	const [openedWith] = useState(list.summary.limit ?? 0);
	const limit = list.summary.limit ?? openedWith;
	const { save, failure, clearFailure, isPending } = useChooseGoals({ onClose });
	/** The picks that can still be made, in the order shown. */
	const among = (picked: readonly string[]) =>
		activeIds.filter((id) => picked.includes(id));
	const form = useForm({
		defaultValues: start,
		onSubmit: ({ value }) => save(among(value.goalIds)),
	});
	return (
		<form.Field name="goalIds">
			{(field) => {
				const chosen = among(field.state.value);
				const issue = choiceIssue(chosen, activeIds, list.summary.limit);
				const isOver = issue === GOAL_MESSAGES.nothingToChoose;
				const title = chooseTitle(limit);
				return (
					<WriteDialog
						title={title}
						isOpen
						onClose={onClose}
						isPending={isPending}
						failure={isOver ? issue : failure}
						dismissLabel={CHOOSE_TEXT.notNow}
						confirmLabel={CHOOSE_TEXT.save}
						footerStart={
							!isOver && (
								<span
									role="status"
									className={cn(
										"text-label figures",
										chosen.length > limit ?
											"text-neg"
										:	"text-ink-2",
									)}
								>
									{`${chosen.length} of ${limit} chosen`}
								</span>
							)
						}
						isReady={issue === null}
						onConfirm={() => void form.handleSubmit()}
						offlineNote={FORM_TEXT.offline}
					>
						{!isOver && (
							<>
								<p className="text-body text-ink">
									{CHOOSE_TEXT.intro}
								</p>
								<AriaCheckboxGroup
									aria-label={title}
									value={chosen}
									onChange={(next) => {
										field.handleChange(next);
										clearFailure();
									}}
									isDisabled={isPending}
									className="flex flex-col"
								>
									{goals.map((goal) => (
										<ChooseGoalRow
											key={goal.id}
											goal={goal}
											formats={formats}
										/>
									))}
								</AriaCheckboxGroup>
							</>
						)}
					</WriteDialog>
				);
			}}
		</form.Field>
	);
}
