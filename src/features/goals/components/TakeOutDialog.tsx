"use client";

import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useRef, useState } from "react";

import { Button } from "@/components/actions/Button";
import { AmountInput } from "@/components/forms/AmountInput";
import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { formatAmountInput, tidyAmount } from "@/lib/amount";
import { monthOf } from "@/lib/budgets/months";
import type { GoalMoneyMoved } from "@/lib/goals/answers";
import { useMoneySave } from "../hooks/useMoneySave";
import { useMonthSpending } from "../hooks/useMonthSpending";
import { useServerMessages } from "../hooks/useServerMessages";
import {
	destinationOptions,
	kindOf,
	otherGoals,
	startDestination,
} from "../lib/destination";
import { FORM_TEXT, MONEY_TEXT, TAKE_OUT_TEXT } from "../lib/messages";
import { amountOf, savedGoal } from "../lib/money";
import { takeOutPath } from "../lib/paths";
import {
	canTakeAll,
	inItText,
	overText,
	placeTakeOut,
	takenMinor,
	takeOutBody,
	takeOutEffects,
	type TakeOutField,
	takeOutLabel,
	takeOutMessages,
	type TakeOutValues,
} from "../lib/take-out";
import type { MoneyDialogProps } from "./AddMoneyDialog";
import { MoneyDestination } from "./MoneyDestination";
import { WhatChanges } from "./WhatChanges";

/**
 * "Take money out of Vacation" (BR-F06-25): how much, at most what is in it; where it goes; and
 * what that changes. One request writes the withdrawal and, with it, the expense or the other
 * Goal's contribution. The figures are the Goals' as last read, so once the server refused an
 * amount as too much, the most that can be taken out is the new one.
 */
export function TakeOutDialog({
	goal: opened,
	list,
	formats,
	onClose,
	onSaved,
}: Readonly<MoneyDialogProps>) {
	const goal = savedGoal(list, opened);
	const others = otherGoals(list.items, goal.id);
	const [start] = useState((): TakeOutValues => ({
		amount: "",
		...startDestination(others),
	}));
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const { say, forget, messageOf } = useServerMessages<TakeOutField>();
	const { save, failure, clearFailure, isPending } = useMoneySave<GoalMoneyMoved>({
		onClose,
		onSaved,
		onFields: (fields) => {
			const placed = placeTakeOut(fields);
			say(placed.fields);
			focusInvalid();
			return placed.line;
		},
		rowsOf: (moved) => moved.transactions,
	});
	const form = useForm({
		defaultValues: start,
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const fields = takeOutMessages(value, goal, others, formats);
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: ({ value }) => {
			say({});
			return save(({ idOf, now }) => {
				const ids = {
					withdrawalId: idOf("withdrawal"),
					secondId: idOf("second"),
				};
				const body = takeOutBody(value, others, { ...ids, now }, formats);
				return (
					body && {
						path: takeOutPath(goal.id),
						body,
						hasExpense: body.to.kind === "expense",
						confirm: (saved) => ({
							kind: "take-out",
							before: goal,
							saved,
						}),
					}
				);
			});
		},
	});
	const values = useSelector(form.store, (state) => state.values);
	const change = (changed: Partial<TakeOutValues>) => {
		for (const [name, value] of Object.entries(changed)) {
			form.setFieldValue(name as keyof TakeOutValues, value);
			forget(name as TakeOutField);
		}
		clearFailure();
	};

	const kind = kindOf(values, others);
	const amountMinor = takenMinor(values, goal, formats);
	const spending = useMonthSpending(
		monthOf(formats.today),
		formats.currency,
		kind === "expense",
	);
	return (
		<WriteDialog
			title={TAKE_OUT_TEXT.title(goal.name)}
			isOpen
			onClose={onClose}
			isPending={isPending}
			failure={failure}
			dismissLabel={FORM_TEXT.cancel}
			confirmLabel={takeOutLabel(amountMinor, kind, formats)}
			isReady
			onConfirm={() => void form.handleSubmit()}
			offlineNote={FORM_TEXT.offline}
			formRef={formRef}
		>
			<div className="flex flex-col gap-1">
				<form.Field name="amount">
					{(field) => (
						<AmountInput
							label={MONEY_TEXT.amount}
							autoFocus
							currency={formats.currency}
							numberLocale={formats.numberLocale}
							value={field.state.value}
							onChange={(amount) => change({ amount })}
							onBlur={() =>
								form.setFieldValue(
									"amount",
									tidyAmount(form.state.values.amount, formats),
								)
							}
							error={
								messageOf(field)
								// Too much says so as it is typed.
								?? overText(
									amountOf(values.amount, formats),
									goal,
									formats,
								)
								?? undefined
							}
							isDisabled={isPending}
						/>
					)}
				</form.Field>
				<div className="text-caption text-ink-2 figures flex flex-wrap items-center gap-x-1">
					<span className="wrap-anywhere">{inItText(goal, formats)}</span>
					{canTakeAll(goal, formats) && (
						<Button
							variant="row"
							size="sm"
							isDisabled={isPending}
							onPress={() =>
								change({
									amount: formatAmountInput(
										goal.progressMinor,
										formats,
									),
								})
							}
						>
							{TAKE_OUT_TEXT.all}
						</Button>
					)}
				</div>
			</div>
			<form.Field name="payee">
				{(payee) => (
					<form.Field name="category">
						{(category) => (
							<form.Field name="toGoalId">
								{(toGoalId) => (
									<MoneyDestination
										label={TAKE_OUT_TEXT.where}
										options={destinationOptions(others)}
										values={values}
										onChange={change}
										messages={{
											payee: messageOf(payee),
											category: messageOf(category),
											toGoalId: messageOf(toGoalId),
										}}
										others={others}
										amountMinor={amountMinor}
										formats={formats}
										isDisabled={isPending}
									/>
								)}
							</form.Field>
						)}
					</form.Field>
				)}
			</form.Field>
			{amountMinor !== null && (
				<WhatChanges
					effects={takeOutEffects(
						goal,
						amountMinor,
						kind,
						{
							unallocatedMinor: list.summary.unallocatedAllTimeMinor,
							spending,
						},
						formats,
					)}
				/>
			)}
		</WriteDialog>
	);
}
