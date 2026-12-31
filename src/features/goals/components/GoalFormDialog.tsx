"use client";

import {
	type AnyFieldApi,
	revalidateLogic,
	useForm,
	useSelector,
} from "@tanstack/react-form";
import { Info } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/actions/Button";
import { GoalMark } from "@/components/data/GoalMark";
import { FormNote } from "@/components/feedback/FormNote";
import { AmountInput } from "@/components/forms/AmountInput";
import { DatePicker } from "@/components/forms/DatePicker";
import { Segmented } from "@/components/forms/Segmented";
import { TextInput } from "@/components/forms/TextInput";
import { WriteDialog } from "@/components/surfaces/WriteDialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { WIDE_QUERY } from "@/hooks/useWideWindow";
import { formatAmountInput, parseAmount } from "@/lib/amount";
import { formatDateYear } from "@/lib/date-format";
import type { WeekStart } from "@/lib/geo";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { type GoalFormats, overSavingText } from "@/lib/goals/labels";
import { targetDateMax } from "@/lib/goals/schemas";
import { shiftDays } from "@/lib/time";
import { useGoalSave } from "../hooks/useGoalSave";
import {
	type FormField,
	formMessages,
	type FormMessages,
	type FormValues,
	openingHint,
	placeMessages,
	planMeaning,
	readForm,
	startValues,
	wasHints,
} from "../lib/form";
import type { GoalPreset, PlanKind } from "../lib/ideas";
import { FORM_TEXT } from "../lib/messages";
import type { Confirmed } from "../lib/notices";
import { ConflictDialog } from "./ConflictDialog";
import { IconColorPicker } from "./IconColorPicker";

export type GoalFormDialogProps = {
	/** The Goal to edit, or `null` for New Goal. */
	goal: GoalItem | null;
	/** What an idea fills New Goal in with (BR-F06-45). */
	preset?: GoalPreset;
	/** Edit opens on "By a date" with the date focused, for the plan's buttons (D-707). */
	atDate?: boolean;
	/** The page's Goals, for what the others need. */
	list: GoalList;
	formats: GoalFormats;
	/** The profile's, for the calendar. */
	firstDayOfWeek: WeekStart;
	onClose: () => void;
	onSaved: (confirmed: Confirmed) => void;
	/** The server found no free place for a new Goal: opens the popover over the form. */
	onLimit: () => void;
};

const PLANS = ["date", "amount", "none"] as const satisfies readonly PlanKind[];

/**
 * "New Goal" and "Edit Vacation" (BR-F06-27), a bottom sheet on phones: the name with its icon,
 * the target, how to plan it with what that means, and on New Goal what is already saved. The
 * boxes are checked with the server's own rules, each again as it changes once a Save was
 * refused, and Save moves focus to the first message. A create sends one `POST` with ids that
 * stay the same while the form is open; an Edit one `PATCH` of what changed, or nothing.
 */
export function GoalFormDialog({
	goal,
	preset,
	atDate = false,
	list,
	formats,
	firstDayOfWeek,
	onClose,
	onSaved,
	onLimit,
}: Readonly<GoalFormDialogProps>) {
	// The form works on the Goal as it was when it opened, so a refetch never moves the version
	// it is saved against, and another device's change meets a 409.
	const [edited] = useState(goal);
	const [start] = useState(() =>
		startValues(edited, { ...(preset ? { preset } : {}), atDate }, formats),
	);
	const [isPicking, setPicking] = useState(false);
	/** What the server said under each box, until the box changes. */
	const [said, setSaid] = useState<FormMessages>({});
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const isWide = useMediaQuery(WIDE_QUERY, true);
	const isNew = edited === null;

	const form = useForm({
		defaultValues: start,
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const fields = formMessages(value, edited, formats);
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: ({ value }) => {
			setSaid({});
			return save(value);
		},
	});
	const values = useSelector(form.store, (state) => state.values);
	const { save, failure, clearFailure, conflict, isPending } = useGoalSave({
		goal: edited,
		formats,
		onClose,
		onSaved,
		onLimit,
		onFields: (fields) => {
			const placed = placeMessages(fields, form.state.values.plan);
			setSaid(placed.fields);
			focusInvalid();
			return placed.line;
		},
	});

	const reading = readForm(values, edited, formats);
	const was = wasHints(values, edited, formats);
	const live = formMessages(values, edited, formats);
	const meaning = planMeaning(values, edited, list, formats);
	const { unallocatedAllTimeMinor: unallocated } = list.summary;
	const overSaving = overSavingText(reading.openingMinor, unallocated, formats);

	const change = <Field extends keyof FormValues>(
		field: Field,
		value: FormValues[Field],
	) => {
		form.setFieldValue(field, value as never);
		setSaid((now) => ({ ...now, [field]: undefined }));
		clearFailure();
	};
	/** The server's message under a box, else the first of the form's own. */
	const messageOf = (field: AnyFieldApi, name: FormField) =>
		said[name] ?? (field.state.meta.errors as (string | undefined)[])[0];
	/** Writes an amount the profile's way once its box is left. */
	const tidy = (field: "target" | "monthly" | "opening") => () => {
		const amount = parseAmount(form.state.values[field], formats);
		if (amount.ok)
			form.setFieldValue(field, formatAmountInput(amount.minor, formats));
	};
	const amountProps = {
		currency: formats.currency,
		numberLocale: formats.numberLocale,
		isDisabled: isPending,
	};
	const isPresetTarget =
		preset?.targetMinor != null && reading.targetMinor === preset.targetMinor;
	const targetNote = isPresetTarget ? preset?.targetNote : null;

	return (
		<>
			<WriteDialog
				title={isNew ? FORM_TEXT.addTitle : FORM_TEXT.editTitle(edited.name)}
				isOpen
				onClose={onClose}
				isPending={isPending}
				failure={failure}
				dismissLabel={FORM_TEXT.cancel}
				confirmLabel={isNew ? FORM_TEXT.create : FORM_TEXT.save}
				isReady
				onConfirm={() => void form.handleSubmit()}
				offlineNote={FORM_TEXT.offline}
				formRef={formRef}
			>
				<div className="flex flex-col gap-2">
					<form.Field name="name">
						{(field) => (
							<TextInput
								label={isNew ? FORM_TEXT.newName : FORM_TEXT.name}
								placeholder={FORM_TEXT.namePlaceholder}
								leading={<GoalMark {...reading.look} />}
								autoFocus={!atDate}
								value={field.state.value}
								onChange={(text) => change("name", text)}
								hint={was.name}
								error={messageOf(field, "name")}
								isDisabled={isPending}
							/>
						)}
					</form.Field>
					{isPicking ?
						<IconColorPicker
							value={reading.look}
							onChange={(look) => change("look", look)}
							isDisabled={isPending}
						/>
					:	<div className="text-caption text-ink-3 flex flex-wrap items-center gap-x-1">
							{values.look === null && (
								<span>{FORM_TEXT.suggested}</span>
							)}
							<Button
								variant="row"
								size="sm"
								className={values.look === null ? "" : "-ms-3"}
								isDisabled={isPending}
								onPress={() => setPicking(true)}
							>
								{FORM_TEXT.changeLook}
							</Button>
						</div>
					}
					{was.look && (
						<p className="text-caption text-ink-3">{was.look}</p>
					)}
				</div>
				<form.Field name="target">
					{(field) => (
						<AmountInput
							{...amountProps}
							label={FORM_TEXT.target}
							value={field.state.value}
							onChange={(text) => change("target", text)}
							onBlur={tidy("target")}
							hint={was.target ?? targetNote ?? undefined}
							error={messageOf(field, "target")}
						/>
					)}
				</form.Field>
				<div className="flex flex-col items-start gap-1.5">
					<span
						aria-hidden="true"
						className="text-caption text-ink font-semibold"
					>
						{FORM_TEXT.plan}
					</span>
					<Segmented
						label={FORM_TEXT.plan}
						options={PLANS.map((value) => ({
							value,
							label:
								value === "amount" && !isWide ?
									FORM_TEXT.amountShort
								:	FORM_TEXT.plans[value],
						}))}
						value={values.plan}
						onChange={(plan) => change("plan", plan as PlanKind)}
						isDisabled={isPending}
					/>
					{was.plan && (
						<p className="text-caption text-ink-3">{was.plan}</p>
					)}
				</div>
				{values.plan === "date" && (
					<form.Field name="date">
						{(field) => (
							<DatePicker
								label={FORM_TEXT.reachBy}
								value={field.state.value}
								onChange={(date) => change("date", date)}
								display={formatDateYear(field.state.value, formats)}
								today={formats.today}
								minValue={shiftDays(formats.today, 1)}
								maxValue={targetDateMax(formats.today)}
								firstDayOfWeek={firstDayOfWeek}
								hint={was.date}
								error={messageOf(field, "date")}
								isDisabled={isPending}
								autoFocus={atDate}
							/>
						)}
					</form.Field>
				)}
				{values.plan === "amount" && (
					<form.Field name="monthly">
						{(field) => (
							<AmountInput
								{...amountProps}
								label={FORM_TEXT.monthly}
								value={field.state.value}
								onChange={(text) => change("monthly", text)}
								onBlur={tidy("monthly")}
								hint={was.monthly}
								error={
									messageOf(field, "monthly")
									// Too small an amount says so as it is typed: it gives no date.
									?? (reading.months === null ?
										undefined
									:	live.monthly)
								}
							/>
						)}
					</form.Field>
				)}
				{meaning && (
					<p
						role="status"
						className="rounded-control bg-soft text-body text-ink figures px-3.5 py-2.5"
					>
						{meaning.lead !== "" && (
							<strong className="font-semibold">{meaning.lead}</strong>
						)}{" "}
						{meaning.rest}
					</p>
				)}
				{isNew && (
					<form.Field name="opening">
						{(field) => (
							<AmountInput
								{...amountProps}
								size="md"
								label={FORM_TEXT.opening}
								optional
								value={field.state.value}
								onChange={(text) => change("opening", text)}
								onBlur={tidy("opening")}
								hint={openingHint(unallocated, formats)}
								error={messageOf(field, "opening")}
							/>
						)}
					</form.Field>
				)}
				{overSaving !== null && (
					<FormNote icon={Info}>{overSaving}</FormNote>
				)}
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
