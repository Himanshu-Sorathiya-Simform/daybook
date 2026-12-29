"use client";

import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { Info } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/actions/Button";
import { GoalBar } from "@/components/data/GoalBar";
import { GoalMark } from "@/components/data/GoalMark";
import { Money } from "@/components/data/Money";
import { FormNote } from "@/components/feedback/FormNote";
import { AmountInput } from "@/components/forms/AmountInput";
import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { tidyAmount } from "@/lib/amount";
import { percentOf } from "@/lib/budgets/labels";
import type { GoalItem, GoalMoneyMoved } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { useMoneySave } from "../hooks/useMoneySave";
import { useServerMessages } from "../hooks/useServerMessages";
import { FORM_TEXT, SHARE_TEXT } from "../lib/messages";
import { SHARE_PATH } from "../lib/paths";
import {
	placeShare,
	readShare,
	shareBody,
	shareGoals,
	sharedTenths,
	shareLabel,
	type ShareReading,
	shareReason,
	startShare,
} from "../lib/share";
import type { MoneyDialogProps } from "./AddMoneyDialog";
import { BeforeAfter } from "./WhatChanges";

/** What a Goal is and what the amount beside it does: its bar, percent and the reason. */
function ShareGoal({
	goal,
	amountMinor,
	formats,
}: Readonly<{ goal: GoalItem; amountMinor: number; formats: GoalFormats }>) {
	const now = percentOf(goal.percentTenths, formats);
	const next = sharedTenths(goal, amountMinor);
	return (
		<div className="flex min-w-0 flex-col gap-1.5">
			<h3 className="text-body text-ink font-semibold wrap-anywhere">
				{goal.name}
			</h3>
			<GoalBar
				percentTenths={goal.percentTenths}
				addedTenths={next - goal.percentTenths}
				color={goal.color}
			/>
			<p className="text-caption text-ink-2 figures">
				{amountMinor > 0 ?
					<BeforeAfter
						before={now}
						after={percentOf(next, formats)}
					/>
				:	now}
				{` · ${shareReason(goal, formats)}`}
			</p>
		</div>
	);
}

/**
 * "Share out your savings" (BR-F06-26): an amount for each Goal that still needs money, starting
 * at its suggestion, then what goes to Goals and what is left. One request writes them all, or
 * none. More than what is unallocated is allowed, and said.
 */
export function ShareOutDialog({
	list,
	formats,
	onClose,
	onSaved,
}: Readonly<Omit<MoneyDialogProps, "goal">>) {
	const goals = shareGoals(list.items);
	const unallocated = list.summary.unallocatedAllTimeMinor;
	const [start] = useState(() => startShare(goals, unallocated, formats));
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const { say, forget, messageOf } = useServerMessages<string>();
	/** What the last Save sent, whose order the server's messages follow. */
	const sent = useRef<ShareReading["items"]>([]);
	const { save, failure, clearFailure, isPending } = useMoneySave<GoalMoneyMoved>({
		onClose,
		onSaved,
		onFields: (fields) => {
			const placed = placeShare(fields, sent.current);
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
				const fields = readShare(value, goals, formats).messages;
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: ({ value }) => {
			say({});
			const reading = readShare(value, goals, formats);
			sent.current = reading.items;
			return save((at) => ({
				path: SHARE_PATH,
				body: shareBody(reading, at, formats),
				hasExpense: false,
				confirm: (saved) => ({ kind: "share", saved }),
			}));
		},
	});
	const values = useSelector(form.store, (state) => state.values);
	const change = (id: string, text: string) => {
		form.setFieldValue(id, text);
		forget(id);
		clearFailure();
	};

	const reading = readShare(values, goals, formats);
	const left = unallocated - reading.totalMinor;
	const money = { currency: formats.currency, numberLocale: formats.numberLocale };
	return (
		<WriteDialog
			title={SHARE_TEXT.title}
			isOpen
			size="lg"
			onClose={onClose}
			isPending={isPending}
			failure={failure}
			dismissLabel={FORM_TEXT.cancel}
			confirmLabel={shareLabel(reading, formats)}
			footerStart={
				<Button
					variant="ghost"
					isDisabled={isPending}
					onPress={() => {
						for (const { id } of goals) change(id, "");
					}}
				>
					{SHARE_TEXT.clear}
				</Button>
			}
			isReady={reading.totalMinor > 0}
			onConfirm={() => void form.handleSubmit()}
			offlineNote={FORM_TEXT.offline}
			formRef={formRef}
		>
			<p className="flex flex-wrap items-baseline justify-between gap-x-3">
				<span className="text-body text-ink">{SHARE_TEXT.now}</span>{" "}
				<Money
					{...money}
					minor={unallocated}
					className="text-figure"
				/>
			</p>
			<ul className="flex flex-col">
				{goals.map((goal) => (
					<li
						key={goal.id}
						className="border-line grid grid-cols-[auto_minmax(0,1fr)_8.5rem] items-start gap-3 border-t py-3"
					>
						<GoalMark
							icon={goal.icon}
							color={goal.color}
						/>
						<ShareGoal
							goal={goal}
							amountMinor={
								reading.items.find((each) => each.goalId === goal.id)
									?.amountMinor ?? 0
							}
							formats={formats}
						/>
						<form.Field name={goal.id}>
							{(field) => (
								<AmountInput
									{...money}
									label={SHARE_TEXT.amountFor(goal.name)}
									isLabelHidden
									size="md"
									placeholder="0"
									value={field.state.value ?? ""}
									onChange={(text) => change(goal.id, text)}
									onBlur={() =>
										form.setFieldValue(
											goal.id,
											tidyAmount(
												form.state.values[goal.id] ?? "",
												formats,
											),
										)
									}
									error={messageOf(field)}
									isDisabled={isPending}
								/>
							)}
						</form.Field>
					</li>
				))}
			</ul>
			<dl className="bg-soft rounded-control text-body text-ink figures flex flex-col gap-1.5 px-3.5 py-2.5">
				<div className="flex flex-wrap justify-between gap-x-3">
					<dt>{SHARE_TEXT.going}</dt>
					<dd>
						<Money
							{...money}
							minor={reading.totalMinor}
						/>
					</dd>
				</div>
				<div className="flex flex-wrap justify-between gap-x-3 font-semibold">
					<dt>{SHARE_TEXT.left}</dt>
					<dd>
						<Money
							{...money}
							minor={left}
						/>
					</dd>
				</div>
			</dl>
			{left < 0 && <FormNote icon={Info}>{SHARE_TEXT.over}</FormNote>}
		</WriteDialog>
	);
}
