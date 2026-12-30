"use client";

import {
	type AnyFieldApi,
	revalidateLogic,
	useForm,
	useSelector,
} from "@tanstack/react-form";
import { Info, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useFormatForAria, useHotkey } from "@tanstack/react-hotkeys";

import { Button } from "@/components/actions/Button";
import { FormAlert } from "@/components/feedback/FormAlert";
import { FormNote } from "@/components/feedback/FormNote";
import { OfflineNote } from "@/components/feedback/OfflineNote";
import { AmountInput } from "@/components/forms/AmountInput";
import { CategoryTiles } from "@/components/forms/CategoryTiles";
import { DatePicker } from "@/components/forms/DatePicker";
import { Segmented } from "@/components/forms/Segmented";
import { TextInput } from "@/components/forms/TextInput";
import { TimeField } from "@/components/forms/TimeField";
import { Dialog } from "@/components/surfaces/Dialog";
import { PayeeField } from "@/components/forms/PayeeField";
import { usePayees } from "@/hooks/usePayees";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { useGoals } from "@/hooks/useGoals";
import { useOnline } from "@/hooks/useOnline";
import { shortcutLabel } from "@/lib/shortcut-label";
import { formatDayHeader, formatTime } from "@/lib/date-format";
import { parseAmount, tidyAmount } from "@/lib/amount";
import type { WeekStart } from "@/lib/geo";
import { overSavingText } from "@/lib/goals/labels";
import { todayIn } from "@/lib/time";
import { categoryTiles } from "@/lib/transactions/category-tiles";
import { counterOf, entryDateLabel } from "@/lib/transactions/entry-fields";
import { isGoalType } from "@/lib/transactions/model";
import { useEntryPayeeFill } from "../hooks/useEntryPayeeFill";
import { useEntrySave } from "../hooks/useEntrySave";
import { useEntryWrite } from "../hooks/useEntryWrite";
import { useDeleteDialogOpen } from "../hooks/useTransactionDeletes";
import type { SaveKind } from "../hooks/useEntryDialog";
import {
	calendarBounds,
	checkEntry,
	createBody,
	editBody,
	editCalendarNote,
	ENTRY_TEXT,
	ENTRY_TITLES,
	type EntryField,
	type EntryLocale,
	type EntryMode,
	type EntryType,
	type EntryValues,
	hasFixedDate,
	isChanged,
	modeValues,
	nextValues,
	rowWindow,
	showsField,
	typeCaption,
	typeOptions,
} from "../lib/entry";
import {
	addedToGoals,
	goalChoice,
	offeredGoals,
	readOnlyReason,
} from "../lib/goals";
import type { TransactionAnswer } from "../lib/types";
import { ChargeNotice } from "./ChargeNotice";
import { DiscardDialog } from "./DiscardDialog";
import { EntryConflictDialog } from "./EntryConflictDialog";
import { FixedDateTime } from "./FixedDateTime";
import { GoalField } from "./GoalField";

export type EntryDialogProps = {
	/** A new Transaction (the default), or an edit or a duplicate of a row (BR-F03-48). */
	mode?: EntryMode;
	isOpen: boolean;
	/** Closes it; it never closes itself while a save runs. */
	onClose: () => void;
	/** A create was confirmed (BR-F03-21, D-548). */
	onCreated: (row: TransactionAnswer, kind: SaveKind) => void;
	/** An edit was confirmed (BR-F03-23); the dialog closes itself after. */
	onEdited?: (row: TransactionAnswer) => void;
	/** An edit met a 404: the row was deleted elsewhere (BR-F03-25); the dialog closes itself
	 * after. */
	onGone?: (id: string) => void;
	/** Delete on an edit: the confirm asks over the dialog, which closes through `onConfirmed`
	 * once the delete is confirmed (BR-F03-26, D-84). */
	onDelete?: (row: TransactionAnswer, onConfirmed: () => void) => void;
	locale: EntryLocale;
	firstDayOfWeek: WeekStart;
};

/** Saves from anywhere in the dialog, text fields included (BR-F03-52). */
const SAVE_KEY = "Mod+Enter";

/** `SAVE_KEY`, registered from inside the dialog, whose hotkey scope rests every shortcut
 * outside it (D-671). It listens before the fields' own handlers: a category tile's label takes
 * Enter, Ctrl or not, as a press of its own and stops it there. */
function SaveShortcut({
	onSave,
	enabled,
}: Readonly<{ onSave: () => void; enabled: boolean }>) {
	useHotkey(SAVE_KEY, onSave, {
		enabled,
		capture: true,
		meta: { name: "Save", group: "Forms" },
	});
	return null;
}

/**
 * The entry dialog (BR-F03-48, BR-F03-75, BR-F03-77): Type, Amount (focused), Payee, Category,
 * Date and Time, Description, and Note behind "Add a note"; for To Goal and From Goal, the Goal
 * in place of Payee, Category and Description, which keep what they held while hidden. A bottom
 * sheet below 768 px.
 * - **New:** an expense, today and now in the profile zone (BR-F03-07); the date can be today
 *   or one of the 10 days before (BR-F03-08).
 * - **Duplicate:** a new Transaction with the row's values, dated now (BR-F03-28).
 * - **Edit:** the row's values (D-238). Save sends only what changed, at the row's version,
 *   and closes with no request when nothing did (BR-F03-23, D-552). A changed date must lie in
 *   the row's own window (BR-F03-11). A charge's type, date and time, and a demo row's date and
 *   time, show as text (BR-F03-16, BR-F03-75). A 409 opens the conflict view (BR-F03-24) and a
 *   404 closes it (BR-F03-25). Delete asks "Delete this Transaction?" over it; once confirmed
 *   the dialog closes, unsaved changes and all, and the row is deleted with Undo (BR-F03-26).
 *
 * A contribution above what is unallocated says so, and still saves (BR-F03-15). An edit of a
 * Transaction whose Goal turns out to be completed, archived or locked becomes read-only, with
 * the reason and Close alone (BR-F03-50, flow 7.3).
 *
 * Save checks every field, then on each change (as F01's forms do), and sends one request with
 * a new key per press. A refusal keeps the dialog open: field messages go under their fields
 * with focus on the first, anything else is one line at the top (flows 7.1 and 7.3). Offline,
 * Save is disabled until M5 (D-241). Ctrl or Cmd+Enter saves, and closing with changes asks
 * first (BR-F03-49).
 */
export function EntryDialog({
	mode: opening = { kind: "new" },
	isOpen,
	onClose,
	onCreated,
	onEdited,
	onGone,
	onDelete,
	locale,
	firstDayOfWeek,
}: Readonly<EntryDialogProps>) {
	const online = useOnline();
	// The delete confirm, open over the dialog, takes the keys while it is.
	const deleting = useDeleteDialogOpen();
	const { data: payees } = usePayees();
	const [opened] = useState(() => new Date());
	const today = todayIn(locale.timezone, opened);
	// "Save and add another" on a duplicate goes on as a new Transaction.
	const [mode, setMode] = useState<EntryMode>(opening);
	const [start, setStart] = useState(() => modeValues(opening, locale, opened));

	const [noteOpen, setNoteOpen] = useState(start.note !== "");
	const [confirming, setConfirming] = useState(false);
	const [restarts, setRestarts] = useState(0);
	const formRef = useRef<HTMLFormElement>(null);
	const kind = useRef<SaveKind>("save");
	const focusInvalid = useFocusFirstInvalid(formRef);
	const editing = mode.kind === "edit" ? mode.row : null;
	const write = useEntryWrite({
		editing,
		locale,
		isShown: (field) => showsField(form.getFieldValue("type"), field),
		onClose,
		onFieldsRefused: focusInvalid,
	});
	const entrySave = useEntrySave({
		write,
		editing,
		locale,
		onEdited,
		onGone,
		onClose,
	});
	const { server, failure, conflict } = write;
	const { busy } = entrySave;
	const fixed = editing !== null && hasFixedDate(editing);
	const charge = editing?.source === "subscription";
	const ownWindow = editing ? rowWindow(editing.createdAt, locale.timezone) : null;
	const rules = ownWindow && { start, window: ownWindow };
	const title = ENTRY_TITLES[mode.kind];
	const captionId = useId();

	const check = (value: EntryValues, now: Date) =>
		checkEntry(
			value,
			locale,
			now,
			rules ?? undefined,
			goals.data && offeredGoals(value.type, goals.data, editing),
		);

	const form = useForm({
		defaultValues: start,
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const checked = check(value, new Date());
				return checked.ok ? undefined : { fields: checked.fields };
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: async ({ value }) => {
			const now = new Date();
			const checked = check(value, now);
			if (!checked.ok) return;
			write.reset();
			if (editing) {
				const change = editBody(
					value,
					checked,
					{ row: editing, start },
					locale,
				);
				// Nothing changed: the server refuses an empty edit, so nothing is sent (D-552).
				if (change === null) {
					onClose();
					return;
				}
				await entrySave.sendEdit(change, editing.version);
				return;
			}
			const saving = kind.current;
			const row = await entrySave.sendCreate(
				createBody(value, checked, locale, now),
			);
			if (row === null) return;
			onCreated(row, saving);
			if (saving === "save") {
				onClose();
				return;
			}
			const next = nextValues(value);
			form.reset(next);
			setStart(next);
			setMode({ kind: "new" });
			fill.reset();
			setNoteOpen(false);
			setRestarts((count) => count + 1);
		},
	});

	const type = useSelector(form.store, (state) => state.values.type);
	const amountText = useSelector(form.store, (state) => state.values.amount);
	const isGoal = isGoalType(type);
	const goals = useGoals({ enabled: isGoal });
	const formats = { ...locale, today };
	const readOnly = editing ? readOnlyReason(editing, goals.data) : null;
	const isFixed = busy || readOnly !== null;
	const amountNow = parseAmount(amountText, locale);
	const overSaving =
		goals.data && amountNow.ok ?
			overSavingText(
				addedToGoals({ type, amountMinor: amountNow.minor }, editing),
				goals.data.summary.unallocatedAllTimeMinor,
				locale,
			)
		:	null;

	// After "Save and add another", Amount takes focus again (BR-F03-21).
	useEffect(() => {
		if (restarts > 0) {
			formRef.current
				?.querySelector<HTMLInputElement>('input[name="amount"]')
				?.focus();
		}
	}, [restarts]);

	const clear = write.clear;

	const messageOf = (field: AnyFieldApi): string | undefined =>
		server[field.name as EntryField]
		?? (field.state.meta.errors as (string | undefined)[])[0];

	const save = (how: SaveKind) => {
		if (isFixed || !online) return;
		kind.current = how;
		void form.handleSubmit();
	};

	const requestClose = () => {
		// What can't be saved is not worth asking about.
		if (readOnly === null && isChanged(form.state.values, start))
			setConfirming(true);
		else onClose();
	};

	const formatForAria = useFormatForAria();
	const fill = useEntryPayeeFill({
		typeNow: () => form.getFieldValue("type"),
		setType: (type) => form.setFieldValue("type", type),
		setPayee: (name) => form.setFieldValue("payee", name),
		setCategory: (category) => form.setFieldValue("category", category),
		clear,
	});

	const { minDate, maxDate } = calendarBounds(start.date, ownWindow, today);

	return (
		<>
			<Dialog
				title={title}
				size="lg"
				isOpen={isOpen}
				onOpenChange={(next) => {
					if (!next) requestClose();
				}}
				isPending={busy}
				footer={
					readOnly !== null ?
						<Button
							// Its own button: React would turn Delete into it, and autoFocus acts on a new one.
							key="close"
							variant="secondary"
							// What had focus is disabled or gone now, and Escape needs focus here.
							autoFocus
							onPress={requestClose}
						>
							Close
						</Button>
					:	<>
							{editing && onDelete && (
								<Button
									variant="danger"
									isDisabled={busy}
									onPress={() => onDelete(editing, onClose)}
								>
									Delete
								</Button>
							)}
							<span className="text-caption text-ink-3 max-md:hidden">
								{shortcutLabel(SAVE_KEY)} to save
							</span>
							<span className="flex-1" />
							<Button
								variant="secondary"
								isDisabled={busy}
								onPress={requestClose}
								className="max-md:hidden"
							>
								Cancel
							</Button>
							{!editing && (
								<Button
									variant="secondary"
									isDisabled={!online || busy}
									onPress={() => save("again")}
								>
									Save and add another
								</Button>
							)}
							<Button
								isDisabled={!online}
								isPending={busy}
								keyShortcuts={formatForAria(SAVE_KEY)}
								onPress={() => save("save")}
							>
								Save
							</Button>
						</>
				}
			>
				<SaveShortcut
					onSave={() => save("save")}
					enabled={isOpen && !confirming && conflict === null && !deleting}
				/>
				<form
					ref={formRef}
					noValidate
					aria-label={title}
					className="flex flex-col gap-3.5"
					onSubmit={(event) => event.preventDefault()}
				>
					{!online && readOnly === null && (
						<OfflineNote>{ENTRY_TEXT.offline}</OfflineNote>
					)}
					{(readOnly ?? failure) && (
						<FormAlert>{readOnly ?? failure}</FormAlert>
					)}
					{charge && editing ?
						<ChargeNotice
							row={editing}
							onFollow={onClose}
						/>
					:	<form.Field name="type">
							{(field) => (
								<div className="flex flex-col gap-1.25">
									<Segmented
										label="Type"
										options={typeOptions(editing)}
										value={field.state.value}
										onChange={(next) => {
											fill.changeType(next as EntryType);
											// What was said of the amount was about the other type.
											clear("amount");
										}}
										isDisabled={isFixed}
										fill
										{...(editing ?
											{ "aria-describedby": captionId }
										:	{})}
									/>
									{editing && (
										<p
											id={captionId}
											className="text-caption text-ink-2"
										>
											{typeCaption(editing.type)}
										</p>
									)}
								</div>
							)}
						</form.Field>
					}
					<form.Field name="amount">
						{(field) => (
							<AmountInput
								label="Amount"
								name="amount"
								autoFocus
								currency={locale.currency}
								numberLocale={locale.numberLocale}
								value={field.state.value}
								onChange={(text) => {
									field.handleChange(text);
									clear("amount");
								}}
								onBlur={() => {
									const tidy = tidyAmount(
										field.state.value,
										locale,
									);
									if (tidy !== field.state.value)
										field.handleChange(tidy);
								}}
								error={messageOf(field)}
								isDisabled={isFixed}
							/>
						)}
					</form.Field>
					{overSaving && <FormNote icon={Info}>{overSaving}</FormNote>}
					{isGoal ?
						<form.Field name="goal">
							{(field) => (
								<GoalField
									choices={
										goals.data
										&& offeredGoals(
											type,
											goals.data,
											editing,
										).map((goal) =>
											goalChoice(goal, type, formats),
										)
									}
									isLoading={goals.isPending && online}
									onRetry={
										online ?
											() => void goals.refetch()
										:	undefined
									}
									onFollow={onClose}
									value={field.state.value}
									onChange={(id) => {
										field.handleChange(id);
										clear("goal");
										clear("amount");
									}}
									error={messageOf(field)}
									isDisabled={isFixed}
								/>
							)}
						</form.Field>
					:	<>
							<form.Field name="payee">
								{(field) => (
									<PayeeField
										value={field.state.value}
										onChange={(text) => {
											field.handleChange(text);
											clear("payee");
										}}
										onChoose={fill.choosePayee}
										error={messageOf(field)}
										isDisabled={isFixed}
									/>
								)}
							</form.Field>
							<form.Field name="category">
								{(field) => {
									const { tiles, rest } = categoryTiles(
										type,
										payees?.categories,
										field.state.value,
										fill.expanded,
									);
									return (
										<CategoryTiles
											tiles={tiles}
											rest={rest}
											isExpanded={fill.expanded}
											onExpandedChange={fill.setExpanded}
											value={field.state.value}
											onChange={(category) => {
												field.handleChange(category);
												clear("category");
												fill.forget();
											}}
											hint={fill.hint}
											error={messageOf(field)}
											isDisabled={isFixed}
										/>
									);
								}}
							</form.Field>
						</>
					}
					{fixed && editing ?
						<FixedDateTime
							date={formatDayHeader(start.date, {
								today,
								dateLocale: locale.dateLocale,
							})}
							time={
								charge ?
									ENTRY_TEXT.auto
								:	formatTime(editing.occurredAt, locale)
							}
						/>
					:	<div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2.5">
							<form.Field name="date">
								{(field) => (
									<DatePicker
										label="Date"
										value={field.state.value}
										onChange={(date) => {
											field.handleChange(date);
											clear("date");
										}}
										display={entryDateLabel(field.state.value, {
											today,
											dateLocale: locale.dateLocale,
										})}
										today={today}
										minValue={minDate}
										maxValue={maxDate}
										firstDayOfWeek={firstDayOfWeek}
										note={
											ownWindow ?
												editCalendarNote(ownWindow, {
													today,
													dateLocale: locale.dateLocale,
												})
											:	ENTRY_TEXT.calendarNote
										}
										hint={
											ownWindow ? undefined : (
												ENTRY_TEXT.dateHint
											)
										}
										error={messageOf(field)}
										isDisabled={isFixed}
									/>
								)}
							</form.Field>
							<form.Field name="time">
								{(field) => (
									<TimeField
										label="Time"
										value={field.state.value}
										onChange={(time) => {
											field.handleChange(time);
											clear("time");
										}}
										error={messageOf(field)}
										isDisabled={isFixed}
									/>
								)}
							</form.Field>
						</div>
					}
					{!isGoal && (
						<form.Field name="description">
							{(field) => (
								<TextInput
									label="Description"
									optional
									hint={ENTRY_TEXT.descriptionHint}
									counter={counterOf(
										"description",
										field.state.value,
									)}
									value={field.state.value}
									onChange={(text) => {
										field.handleChange(text);
										clear("description");
									}}
									error={messageOf(field)}
									isDisabled={isFixed}
								/>
							)}
						</form.Field>
					)}
					{noteOpen ?
						<form.Field name="note">
							{(field) => (
								<TextInput
									label="Note"
									optional
									multiline
									autoFocus
									hint={ENTRY_TEXT.noteHint}
									counter={counterOf("note", field.state.value)}
									value={field.state.value}
									onChange={(text) => {
										field.handleChange(text);
										clear("note");
									}}
									error={messageOf(field)}
									isDisabled={isFixed}
								/>
							)}
						</form.Field>
					:	<Button
							variant="ghost"
							size="sm"
							icon={Plus}
							isDisabled={isFixed}
							onPress={() => setNoteOpen(true)}
							className="self-start"
						>
							Add a note
						</Button>
					}
				</form>
			</Dialog>
			<DiscardDialog
				isOpen={confirming}
				onOpenChange={setConfirming}
				onDiscard={() => {
					setConfirming(false);
					onClose();
				}}
			/>
			{conflict && editing && (
				<EntryConflictDialog
					editing={editing}
					conflict={conflict}
					values={form.state.values}
					start={start}
					locale={locale}
					today={today}
					goals={goals.data}
					onClose={write.closeConflict}
					onKeepMine={() =>
						void entrySave.sendEdit(
							conflict.change,
							conflict.current.version,
						)
					}
					onKeepTheirs={() => write.keepTheirs(conflict.current)}
					isPending={entrySave.isEditing}
				/>
			)}
		</>
	);
}
