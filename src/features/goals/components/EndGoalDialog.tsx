"use client";

import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useRef, useState } from "react";

import { GoalBar } from "@/components/data/GoalBar";
import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { moneyOf } from "@/lib/budgets/labels";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { EndedState } from "@/lib/goals/model";
import { useEndGoal } from "../hooks/useEndGoal";
import { useServerMessages } from "../hooks/useServerMessages";
import {
	type DestinationField,
	destinationMessages,
	type DestinationValues,
	otherGoals,
} from "../lib/destination";
import {
	archiveEffects,
	archiveNote,
	endingBody,
	endingChoice,
	endingLabel,
	endingOptions,
	endingQuestion,
	endingValues,
	placeEnding,
	startEnding,
} from "../lib/ending";
import { leavesPlace } from "../lib/limit";
import { ENDING_TEXT, FORM_TEXT } from "../lib/messages";
import { savedGoal } from "../lib/money";
import { dayOf } from "../lib/rows";
import type { MoneyDialogProps } from "./AddMoneyDialog";
import { ConflictDialog } from "./ConflictDialog";
import { MoneyDestination } from "./MoneyDestination";
import { WhatChanges } from "./WhatChanges";

export type EndGoalDialogProps = MoneyDialogProps & {
	/** What the Goal becomes: Complete, or Archive. */
	to: EndedState;
};

/** How far it got and since when, over Complete's question. */
function Reached({
	goal,
	formats,
}: Readonly<{ goal: GoalItem; formats: GoalFormats }>) {
	return (
		<div className="flex flex-col gap-2">
			<GoalBar
				percentTenths={goal.percentTenths}
				color={goal.color}
				className="h-2.5"
			/>
			<p className="figures flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
				<strong className="text-body text-ink font-semibold">
					{`${moneyOf(goal.progressMinor, formats)} of ${moneyOf(goal.targetMinor, formats)}`}
				</strong>{" "}
				<span className="text-caption text-ink-2">
					{`Started ${dayOf(goal.createdAt, formats)}`}
				</span>
			</p>
		</div>
	);
}

/**
 * "Vacation reached its target" and "Archive Vacation?" (BR-F06-28): what happens to the money in
 * the Goal, then the Goal ends, in one request. All of the money moves or none does, so when
 * another device moved some meanwhile, the dialog says so, shows the new amount and keeps the
 * choice. A Goal with nothing in it has no choice to make.
 */
export function EndGoalDialog({
	goal: opened,
	to,
	list,
	formats,
	onClose,
	onSaved,
}: Readonly<EndGoalDialogProps>) {
	const goal = savedGoal(list, opened);
	const others = otherGoals(list.items, goal.id);
	const [start] = useState(() => startEnding(to, others));
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const { say, forget, messageOf } = useServerMessages<DestinationField>();
	const { save, failure, clearFailure, conflict, isPending } = useEndGoal({
		goal,
		to,
		list,
		onClose,
		onSaved,
		onFields: (fields) => {
			const placed = placeEnding(fields);
			say(placed.fields);
			focusInvalid();
			return placed.line;
		},
	});
	const chosen = (values: DestinationValues) =>
		endingValues(values, to, goal, others, formats);
	const form = useForm({
		defaultValues: start,
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const fields = destinationMessages(chosen(value), others);
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: ({ value }) => {
			say({});
			const values = chosen(value);
			return save(endingChoice(values, goal, others), (stamp) =>
				endingBody(to, values, goal, others, stamp, formats),
			);
		},
	});
	const values = chosen(useSelector(form.store, (state) => state.values));
	const change = (changed: Partial<DestinationValues>) => {
		for (const [name, value] of Object.entries(changed)) {
			form.setFieldValue(name as keyof DestinationValues, value);
			forget(name as DestinationField);
		}
		clearFailure();
	};

	const isComplete = to === "completed";
	const { limit } = list.summary;
	const effects =
		isComplete ? null : archiveEffects(goal, values.to, list.summary, formats);
	return (
		<>
			<WriteDialog
				title={
					isComplete ?
						ENDING_TEXT.completeTitle(goal.name)
					:	ENDING_TEXT.archiveTitle(goal.name)
				}
				isOpen
				onClose={onClose}
				isPending={isPending}
				failure={failure}
				dismissLabel={
					isComplete ? ENDING_TEXT.notNow : ENDING_TEXT.keepGoal(goal.name)
				}
				confirmLabel={endingLabel(to, goal, values.to, formats)}
				isReady
				onConfirm={() => void form.handleSubmit()}
				offlineNote={FORM_TEXT.offline}
				formRef={formRef}
			>
				{isComplete ?
					<Reached {...{ goal, formats }} />
				:	<p className="text-body text-ink wrap-anywhere">
						{archiveNote(
							goal.name,
							limit !== null && leavesPlace(list, goal.id),
						)}
					</p>
				}
				{goal.progressMinor > 0 && (
					<form.Field name="payee">
						{(payee) => (
							<form.Field name="category">
								{(category) => (
									<form.Field name="toGoalId">
										{(toGoalId) => (
											<MoneyDestination
												label={endingQuestion(
													to,
													goal,
													formats,
												)}
												options={endingOptions(
													to,
													goal,
													others,
													formats,
												)}
												values={values}
												onChange={change}
												messages={{
													payee: messageOf(payee),
													category: messageOf(category),
													toGoalId: messageOf(toGoalId),
												}}
												others={others}
												amountMinor={goal.progressMinor}
												formats={formats}
												isDisabled={isPending}
											/>
										)}
									</form.Field>
								)}
							</form.Field>
						)}
					</form.Field>
				)}
				{effects && <WhatChanges effects={effects} />}
			</WriteDialog>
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
