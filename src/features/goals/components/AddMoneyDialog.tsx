"use client";

import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { Info } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/actions/Button";
import { FormNote } from "@/components/feedback/FormNote";
import { AmountInput } from "@/components/forms/AmountInput";
import { DatePicker } from "@/components/forms/DatePicker";
import { TextInput } from "@/components/forms/TextInput";
import { ToggleChips } from "@/components/forms/ToggleChips";
import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { formatAmountInput, tidyAmount } from "@/lib/amount";
import type { WeekStart } from "@/lib/geo";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { type GoalFormats, overSavingText } from "@/lib/goals/labels";
import {
	counterOf,
	ENTRY_FIELD_TEXT,
	entryDateLabel,
	windowStart,
} from "@/lib/transactions/entry-fields";
import type { Transaction } from "@/lib/transactions/model";
import { useGoalTransactions } from "../hooks/useGoalTransactions";
import { useMoneySave } from "../hooks/useMoneySave";
import { useServerMessages } from "../hooks/useServerMessages";
import {
	addBody,
	addEffects,
	type AddField,
	addLabel,
	addMessages,
	type AddValues,
	placeAdd,
	quickAmounts,
	startAdd,
} from "../lib/add";
import { ADD_TEXT, FORM_TEXT, MONEY_TEXT } from "../lib/messages";
import { amountOf, savedGoal } from "../lib/money";
import type { Confirmed } from "../lib/notices";
import { TRANSACTIONS_PATH } from "../lib/paths";
import { WhatChanges } from "./WhatChanges";

export type MoneyDialogProps = {
	/** The Goal as it was when the dialog opened. */
	goal: GoalItem;
	list: GoalList;
	formats: GoalFormats;
	onClose: () => void;
	onSaved: (confirmed: Confirmed) => void;
};

export type AddMoneyDialogProps = MoneyDialogProps & { firstDayOfWeek: WeekStart };

/**
 * "Add money to Vacation" (BR-F06-24): the amount, starting at the suggestion, with its quick
 * amounts; what it changes; a note when it is more than what is unallocated, which it can still
 * be; and, on request, the date and a note. Save writes one contribution. The figures are the
 * Goal's as last read, so a refetch while it is open shows in them.
 */
export function AddMoneyDialog({
	goal: opened,
	list,
	formats,
	firstDayOfWeek,
	onClose,
	onSaved,
}: Readonly<AddMoneyDialogProps>) {
	const goal = savedGoal(list, opened);
	const [start] = useState(() => startAdd(opened, formats));
	const [isMore, setMore] = useState(false);
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const { say, forget, messageOf } = useServerMessages<AddField>();
	const transactions = useGoalTransactions(goal.id);
	const { save, failure, clearFailure, isPending } = useMoneySave<Transaction>({
		onClose,
		onSaved,
		onFields: (fields) => {
			const placed = placeAdd(fields);
			say(placed.fields);
			// The date and the note have to show for their messages to.
			if (placed.fields.date || placed.fields.note) setMore(true);
			focusInvalid();
			return placed.line;
		},
		rowsOf: (row) => [row],
	});
	const form = useForm({
		defaultValues: start,
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const fields = addMessages(value, new Date(), formats);
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: ({ value }) => {
			say({});
			return save(({ idOf, now }) => {
				const at = { goalId: goal.id, id: idOf("contribution"), now };
				const body = addBody(value, at, formats);
				return (
					body && {
						path: TRANSACTIONS_PATH,
						body,
						hasExpense: false,
						confirm: (saved) => ({ kind: "add", before: goal, saved }),
					}
				);
			});
		},
	});
	const values = useSelector(form.store, (state) => state.values);
	const change = <Name extends AddField>(name: Name, value: AddValues[Name]) => {
		form.setFieldValue(name, value as never);
		forget(name);
		clearFailure();
	};

	const amountMinor = amountOf(values.amount, formats);
	const unallocated = list.summary.unallocatedAllTimeMinor;
	const quick = quickAmounts(goal, transactions.data, formats);
	const chosen = quick.filter((each) => each.amountMinor === amountMinor);
	const overSaving = overSavingText(amountMinor ?? 0, unallocated, formats);
	const date = values.date ?? formats.today;
	return (
		<WriteDialog
			title={ADD_TEXT.title(goal.name)}
			isOpen
			onClose={onClose}
			isPending={isPending}
			failure={failure}
			dismissLabel={FORM_TEXT.cancel}
			confirmLabel={addLabel(amountMinor, formats)}
			isReady
			onConfirm={() => void form.handleSubmit()}
			offlineNote={FORM_TEXT.offline}
			formRef={formRef}
		>
			<form.Field name="amount">
				{(field) => (
					<AmountInput
						label={MONEY_TEXT.amount}
						autoFocus
						currency={formats.currency}
						numberLocale={formats.numberLocale}
						value={field.state.value}
						onChange={(text) => change("amount", text)}
						onBlur={() =>
							form.setFieldValue(
								"amount",
								tidyAmount(form.state.values.amount, formats),
							)
						}
						error={messageOf(field)}
						isDisabled={isPending}
					/>
				)}
			</form.Field>
			{quick.length > 0 && (
				<ToggleChips
					label={ADD_TEXT.quick}
					selectionMode="single"
					options={quick.map(({ amountMinor: minor, label }) => ({
						value: String(minor),
						label,
					}))}
					value={chosen.map((each) => String(each.amountMinor))}
					onChange={([minor]) =>
						change("amount", formatAmountInput(Number(minor), formats))
					}
					isDisabled={isPending}
				/>
			)}
			{amountMinor !== null && (
				<WhatChanges
					effects={addEffects(goal, amountMinor, unallocated, formats)}
				/>
			)}
			{overSaving !== null && <FormNote icon={Info}>{overSaving}</FormNote>}
			{isMore ?
				<>
					<form.Field name="date">
						{(field) => (
							<DatePicker
								label={ADD_TEXT.date}
								value={date}
								onChange={(day) =>
									change(
										"date",
										day === formats.today ? null : day,
									)
								}
								display={entryDateLabel(date, formats)}
								today={formats.today}
								minValue={windowStart(formats.today)}
								maxValue={formats.today}
								firstDayOfWeek={firstDayOfWeek}
								note={ENTRY_FIELD_TEXT.calendarNote}
								hint={ENTRY_FIELD_TEXT.dateHint}
								error={messageOf(field)}
								isDisabled={isPending}
								autoFocus
							/>
						)}
					</form.Field>
					<form.Field name="note">
						{(field) => (
							<TextInput
								label={ADD_TEXT.note}
								optional
								multiline
								hint={ENTRY_FIELD_TEXT.noteHint}
								counter={counterOf("note", field.state.value)}
								value={field.state.value}
								onChange={(text) => change("note", text)}
								error={messageOf(field)}
								isDisabled={isPending}
							/>
						)}
					</form.Field>
				</>
			:	<div className="text-caption text-ink-2 figures flex flex-wrap items-center justify-between gap-x-2">
					<span>{entryDateLabel(date, formats)}</span>
					<Button
						variant="row"
						size="sm"
						className="-me-3"
						isDisabled={isPending}
						onPress={() => setMore(true)}
					>
						{ADD_TEXT.more}
					</Button>
				</div>
			}
		</WriteDialog>
	);
}
