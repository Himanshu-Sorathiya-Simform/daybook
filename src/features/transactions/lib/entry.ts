import type { z } from "zod";

import { amountMessage, formatAmountInput, parseAmount } from "@/lib/amount";
import type { CategoryKey } from "@/lib/categories";
import type { CurrencyCode } from "@/lib/currency";
import { formatShortDate, formatTime } from "@/lib/date-format";
import { uuidV7 } from "@/lib/ids";
import { optionalTextSchema, textSchema } from "@/lib/text";
import { todayIn } from "@/lib/time";
import {
	ENTRY_FIELD_TEXT,
	noteSchema,
	TEXT_LIMITS,
	windowStart,
} from "@/lib/transactions/entry-fields";
import { categoriesFor, isGoalType, type TxnType } from "@/lib/transactions/model";
import { PAYEE_MAX } from "@/lib/transactions/payees";
import { localTime, toOccurred } from "@/lib/transactions/occurred";
import {
	TRANSACTION_MESSAGES,
	type TransactionCreateInput,
	type TransactionEditInput,
	typeChangeAllowed,
} from "@/lib/transactions/schemas";
import { subscriptionHref } from "./subscriptions";
import { editWindowMessage } from "./messages";
import type { TransactionAnswer } from "./types";
import type { DialogField } from "./write-errors";

/** The types a Transaction can take, in the dialog's order (BR-F03-48). */
export const ENTRY_TYPES = [
	{ value: "expense", label: "Expense" },
	{ value: "income", label: "Income" },
	{ value: "refund", label: "Refund" },
	{ value: "goal_contribution", label: "To Goal" },
	{ value: "goal_withdrawal", label: "From Goal" },
] as const satisfies readonly { value: TxnType; label: string }[];

export type EntryType = TxnType;

/** The Type control's choices. An edit stays within its row's group, so the other group's types
 * show disabled (BR-F03-02, BR-F03-48). */
export function typeOptions(editing: Pick<TransactionAnswer, "type"> | null) {
	return ENTRY_TYPES.map((option) => ({
		...option,
		isDisabled:
			editing !== null && !typeChangeAllowed(editing.type, option.value),
	}));
}

/** Why an edit's Type has disabled choices (F03 section 8). */
export const typeCaption = (type: EntryType): string =>
	isGoalType(type) ? ENTRY_TEXT.goalTypeCaption : ENTRY_TEXT.typeCaption;

/** The entry dialog's values as the user types them: the amount as text in their own format,
 * the date as `YYYY-MM-DD` and the time as `HH:mm` in the profile zone. */
export type EntryValues = {
	type: EntryType;
	amount: string;
	/** The Goal's id, for To Goal and From Goal. */
	goal: string | null;
	payee: string;
	category: CategoryKey | null;
	date: string;
	/** `null` once every part of the time field is cleared. */
	time: string | null;
	description: string;
	note: string;
};

export type EntryField = keyof EntryValues;

/** The fields the other group of types has instead (BR-F03-48). */
const GOAL_ONLY: readonly EntryField[] = ["goal"];
const NOT_ON_GOAL: readonly EntryField[] = ["payee", "category", "description"];

/** Whether the dialog shows a field for a type. A hidden one keeps what it held, and is never
 * checked or sent (BR-F03-48). */
export function showsField(type: EntryType, field: EntryField): boolean {
	return !(isGoalType(type) ? NOT_ON_GOAL : GOAL_ONLY).includes(field);
}

/** The profile's formats and zone, which the dialog reads and writes in (BR-F02-18). */
export type EntryLocale = {
	currency: CurrencyCode;
	numberLocale: string;
	dateLocale: string;
	timezone: string;
};

/** F03 section 8's entry dialog messages that the page writes itself. */
export const ENTRY_TEXT = {
	newTitle: "New Transaction",
	editTitle: "Edit Transaction",
	duplicateTitle: "Duplicate Transaction",
	saved: "Transaction saved.",
	changesSaved: "Changes saved.",
	auto: "Auto",
	chargeUnlinked:
		"From a deleted Subscription. Its type, date and time are fixed.",
	chargeLinked:
		"Its type, date and time are fixed; editing it stops the Subscription from changing this charge.",
	hidden: "Saved. It's hidden by your filters.",
	show: "Show",
	offline: "You are offline. Connect to save.",
	timeRequired: "Enter a time.",
	descriptionHint: "Shown under the payee in your list.",
	...ENTRY_FIELD_TEXT,
	discardTitle: "Discard changes?",
	discardBody: "What you've typed here won't be saved.",
	typeCaption:
		"To change this into a Goal Transaction, delete it and add a new one.",
	goalTypeCaption: "A Goal Transaction can switch between To Goal and From Goal.",
	goal: "Goal",
	goalsLoading: "Loading Goals",
	goalsFailed: "Goals could not be loaded.",
	goalsRetry: "Retry",
	goalFirst: "Create a Goal first",
} as const;

const M = TRANSACTION_MESSAGES;

/** A refused text's message; a refusal always carries one. */
const messageOf = (error: z.ZodError): string => error.issues[0]?.message ?? "";

/** A new Transaction's values (BR-F03-07): an expense on today's date at the current time,
 * rounded down to the minute, in the profile zone, with no category. */
export function startValues(timezone: string, now: Date): EntryValues {
	return {
		type: "expense",
		amount: "",
		goal: null,
		payee: "",
		category: null,
		date: todayIn(timezone, now),
		time: localTime(now.toISOString(), timezone),
		description: "",
		note: "",
	};
}

/** After "Save and add another" (BR-F03-21): the type, date and time stay, the rest empties. */
export function nextValues(saved: EntryValues): EntryValues {
	return {
		...saved,
		amount: "",
		goal: null,
		payee: "",
		category: null,
		description: "",
		note: "",
	};
}

/** What the dialog is for (BR-F03-48): a new Transaction, a change to a row, or a copy of one. */
export type EntryMode =
	| { kind: "new" }
	| { kind: "edit"; row: TransactionAnswer }
	| { kind: "duplicate"; row: TransactionAnswer };

/** The dialog's title for each mode (BR-F03-48). */
export const ENTRY_TITLES: Record<EntryMode["kind"], string> = {
	new: ENTRY_TEXT.newTitle,
	edit: ENTRY_TEXT.editTitle,
	duplicate: ENTRY_TEXT.duplicateTitle,
};

/**
 * A row's values as the edit dialog shows them (BR-F03-11, D-238): the amount in the user's
 * format, the stored `occurredOn` as the date, and `occurredAt` read in the profile zone as the
 * time, so after a zone change the two can disagree.
 */
export function rowValues(row: TransactionAnswer, locale: EntryLocale): EntryValues {
	return {
		type: row.type,
		amount: formatAmountInput(row.amountMinor, locale),
		goal: row.goalId,
		payee: row.payee ?? "",
		category: row.category,
		date: row.occurredOn,
		time: localTime(row.occurredAt, locale.timezone),
		description: row.description ?? "",
		note: row.note ?? "",
	};
}

/** A duplicate's values (BR-F03-28): the row's type, amount, category or Goal, payee, description
 * and note, dated now, as a new Transaction is. */
export function duplicateValues(
	row: TransactionAnswer,
	locale: EntryLocale,
	now: Date,
): EntryValues {
	const { date, time } = startValues(locale.timezone, now);
	return { ...rowValues(row, locale), date, time };
}

/** The dialog's starting values for its mode, when it opens at `now`. */
export function modeValues(
	mode: EntryMode,
	locale: EntryLocale,
	now: Date,
): EntryValues {
	if (mode.kind === "edit") return rowValues(mode.row, locale);
	if (mode.kind === "duplicate") return duplicateValues(mode.row, locale, now);
	return startValues(locale.timezone, now);
}

/** The words that name a linked charge's Subscription: "Auto from Netflix", from the
 * Subscription's name and not the payee, which an edit can change (BR-F03-16, D-586). */
function autoFrom(row: Pick<TransactionAnswer, "subscription" | "payee">): string {
	return `Auto from ${row.subscription?.name ?? row.payee ?? ""}`;
}

/** The notice in place of Type on a charge's edit (BR-F03-48, BR-F03-16): "Auto from Netflix. Its
 * type, date and time are fixed; …" while linked, the deleted-Subscription form once not. */
export function chargeNotice(
	row: Pick<TransactionAnswer, "subscriptionId" | "subscription" | "payee">,
): string {
	if (row.subscriptionId === null) return ENTRY_TEXT.chargeUnlinked;
	return `${autoFrom(row)}. ${ENTRY_TEXT.chargeLinked}`;
}

/** The link in a linked charge's notice: "Auto from Netflix", leading to the Subscription
 * (BR-F03-16, D-586). `null` once the charge is unlinked, when the notice is plain text. */
export function chargeNoticeLink(
	row: Pick<TransactionAnswer, "subscriptionId" | "subscription" | "payee">,
): { text: string; href: string } | null {
	if (row.subscriptionId === null) return null;
	return { text: autoFrom(row), href: subscriptionHref(row.subscriptionId) };
}

/** Whether a row's date and time are fixed (BR-F03-11, BR-F03-16): a charge's or a demo row's. */
export function hasFixedDate(
	row: Pick<TransactionAnswer, "source" | "demo">,
): boolean {
	return row.source === "subscription" || row.demo;
}

/** A row's time as text, in the profile zone: "Auto" on a charge a Subscription added, which has
 * none of its own (BR-F03-75). */
export function rowTime(
	row: Pick<TransactionAnswer, "source" | "occurredAt">,
	locale: Parameters<typeof formatTime>[1],
): string {
	return row.source === "subscription" ?
			ENTRY_TEXT.auto
		:	formatTime(row.occurredAt, locale);
}

/** A row's entry window (TIME-7, BR-F03-11): its recording date, `createdAt` in the current
 * profile zone, and the 10 days before, as the server checks a changed date. */
export type EntryWindow = { firstOn: string; lastOn: string };

export function rowWindow(createdAt: string, timezone: string): EntryWindow {
	const lastOn = todayIn(timezone, new Date(createdAt));
	return { firstOn: windowStart(lastOn), lastOn };
}

/** The calendar's note on an edit (BR-F03-75): "You can choose a date from 6 Oct to 16 Oct.
 * Arrow keys move, Enter picks." */
export function editCalendarNote(
	{ firstOn, lastOn }: EntryWindow,
	locale: { today: string; dateLocale: string },
): string {
	const short = (date: string) => formatShortDate(date, locale);
	return `You can choose a date from ${short(firstOn)} to ${short(lastOn)}. Arrow keys move, Enter picks.`;
}

/** Whether any field differs from where it started, the date and time included (D-551). */
export function isChanged(values: EntryValues, start: EntryValues): boolean {
	return (Object.keys(start) as EntryField[]).some(
		(field) => values[field] !== start[field],
	);
}

/**
 * The first and last day the calendar offers (BR-F03-08, BR-F03-11): a new Transaction's window
 * ending today, or an edit's own window, widened to the stored date, which after a time zone
 * change can sit a day outside it (D-238).
 */
export function calendarBounds(
	storedDate: string,
	window: EntryWindow | null,
	today: string,
): { minDate: string; maxDate: string } {
	if (window === null) return { minDate: windowStart(today), maxDate: today };
	return {
		minDate: storedDate < window.firstOn ? storedDate : window.firstOn,
		maxDate: storedDate > window.lastOn ? storedDate : window.lastOn,
	};
}

const payeeSchema = textSchema({
	max: PAYEE_MAX,
	messages: { required: M.payeeRequired },
});
const descriptionSchema = optionalTextSchema({ max: TEXT_LIMITS.description.max });

/** The entry's checks: the messages under its fields, or the body's parts once none is left. What
 * the type does not have is `null`. */
export type EntryCheck =
	| { ok: false; fields: Partial<Record<EntryField, string>> }
	| {
			ok: true;
			amountMinor: number;
			goal: string | null;
			payee: string | null;
			category: CategoryKey | null;
			time: string;
			description: string | null;
			note: string | null;
	  };

type EntryMessages = Partial<Record<EntryField, string>>;

/** What only one group of types has. */
type EntryDetails = Pick<
	Extract<EntryCheck, { ok: true }>,
	"goal" | "payee" | "category" | "description"
>;

/** The payee, category and description, with their messages added to `fields`. */
function payeeDetails(values: EntryValues, fields: EntryMessages): EntryDetails {
	const payee = payeeSchema.safeParse(values.payee);
	if (!payee.success) fields.payee = messageOf(payee.error);
	const { category } = values;
	if (category === null || !categoriesFor(values.type).includes(category)) {
		fields.category = M.categoryRequired;
	}
	const description = descriptionSchema.safeParse(values.description);
	if (!description.success) fields.description = messageOf(description.error);
	return {
		goal: null,
		payee: payee.data ?? null,
		category,
		description: description.data ?? null,
	};
}

/** The Goal, with its message added to `fields`. */
function goalDetails(
	{ goal }: EntryValues,
	fields: EntryMessages,
	edit: EditRules | undefined,
	offered: readonly { id: string }[] | undefined,
): EntryDetails {
	const isKept = goal !== null && goal === edit?.start.goal;
	const isOffered = offered?.some(({ id }) => id === goal) ?? goal !== null;
	if (!isKept && !isOffered) fields.goal = M.goalRequired;
	return { goal, payee: null, category: null, description: null };
}

/** What an edit checks against (BR-F03-11): the values the dialog opened with, and the row's
 * own entry window. */
export type EditRules = { start: EntryValues; window: EntryWindow };

/**
 * Checks the dialog's values as F03 section 8 words them: the amount in the user's format
 * (BR-F03-04), the payee, a category of the type, and the text limits (BR-F03-12). Each field
 * gets its first message.
 * - **New:** the date in today's window and a time no later than now, both in the profile zone
 *   at `now` (BR-F03-08, BR-F03-09, D-540, D-551).
 * - **Edit (`edit`):** as the server checks it (BR-F03-11): a changed date must lie in the row's
 *   own window, "Choose a date from 6 Oct to 16 Oct." (D-499); a changed date or time must not
 *   be later than now. A date and time left as they were are not checked.
 *
 * A Goal type needs a Goal among those the picker offers, `offered`, or any while they are not
 * known; the one an edit started with always passes, and the server judges it. The fields the
 * type does not have are not checked (BR-F03-48).
 */
export function checkEntry(
	values: EntryValues,
	locale: EntryLocale,
	now: Date,
	edit?: EditRules,
	offered?: readonly { id: string }[],
): EntryCheck {
	const fields: Partial<Record<EntryField, string>> = {};
	const amount = parseAmount(values.amount, locale);
	if (!amount.ok) fields.amount = amountMessage(amount.error, locale);
	const details =
		isGoalType(values.type) ?
			goalDetails(values, fields, edit, offered)
		:	payeeDetails(values, fields);
	const today = todayIn(locale.timezone, now);
	const dateMoved = values.date !== edit?.start.date;
	if (edit === undefined) {
		if (values.date < windowStart(today) || values.date > today) {
			fields.date = M.dateOutOfWindow;
		}
	} else if (
		dateMoved
		&& (values.date < edit.window.firstOn || values.date > edit.window.lastOn)
	) {
		const short = (date: string) =>
			formatShortDate(date, { today, dateLocale: locale.dateLocale });
		fields.date = editWindowMessage(
			short(edit.window.firstOn),
			short(edit.window.lastOn),
		);
	}
	const { time } = values;
	const moved = dateMoved || time !== edit?.start.time;
	if (time === null) fields.time = ENTRY_TEXT.timeRequired;
	else if (
		moved
		&& values.date === today
		&& time > localTime(now.toISOString(), locale.timezone)
	) {
		fields.time = M.timeInFuture;
	}
	const note = noteSchema.safeParse(values.note);
	if (!note.success) fields.note = messageOf(note.error);

	// Every failure above wrote a message; the repeats only narrow the types.
	if (
		Object.keys(fields).length > 0
		|| !amount.ok
		|| time === null
		|| !note.success
	) {
		return { ok: false, fields };
	}
	return {
		ok: true,
		amountMinor: amount.minor,
		...details,
		time,
		note: note.data,
	};
}

/** The create request for checked values (BR-F03-06, BR-F03-20): a new UUIDv7 and `createdAt`
 * from `now`, and the date and time turned into `occurredAt` in the profile zone (D-496). */
export function createBody(
	values: EntryValues,
	checked: Extract<EntryCheck, { ok: true }>,
	locale: EntryLocale,
	now: Date,
): TransactionCreateInput {
	return {
		id: uuidV7(now.getTime()),
		type: values.type,
		amountMinor: checked.amountMinor,
		currency: locale.currency,
		...toOccurred(values.date, checked.time, locale.timezone),
		createdAt: now.toISOString(),
		category: checked.category,
		goalId: checked.goal,
		payee: checked.payee,
		description: checked.description,
		note: checked.note,
	};
}

/**
 * The edit request for checked values (BR-F03-23): only the fields that differ from the row.
 * An amount brings its currency. When the date or the time moved, `occurredAt` and
 * `occurredOn` go together, the new time combined with the date shown, so a time alone keeps
 * the stored date (BR-F03-11). `null` when nothing changed, since the server refuses an empty
 * edit (D-463).
 */
export function editBody(
	values: EntryValues,
	checked: Extract<EntryCheck, { ok: true }>,
	{ row, start }: { row: TransactionAnswer; start: EntryValues },
	locale: EntryLocale,
): TransactionEditInput | null {
	const body: TransactionEditInput = {};
	if (values.type !== row.type) body.type = values.type;
	if (checked.amountMinor !== row.amountMinor) {
		body.amountMinor = checked.amountMinor;
		body.currency = locale.currency;
	}
	if (checked.goal !== row.goalId) body.goalId = checked.goal;
	if (checked.payee !== row.payee) body.payee = checked.payee;
	if (checked.category !== row.category) body.category = checked.category;
	if (checked.description !== row.description)
		body.description = checked.description;
	if (checked.note !== row.note) body.note = checked.note;
	if (values.date !== start.date || values.time !== start.time) {
		Object.assign(body, toOccurred(values.date, checked.time, locale.timezone));
	}
	return Object.keys(body).length > 0 ? body : null;
}

/** The fields an edit request changes, in the dialog's order, for the conflict view: the date
 * and the time each when it moved, though the request sends them together. */
export function changedFields(
	body: TransactionEditInput,
	values: Pick<EntryValues, "date" | "time">,
	start: Pick<EntryValues, "date" | "time">,
): EntryField[] {
	const fields: EntryField[] = [];
	if (body.type !== undefined) fields.push("type");
	if (body.amountMinor !== undefined) fields.push("amount");
	if (body.goalId !== undefined) fields.push("goal");
	if (body.payee !== undefined) fields.push("payee");
	if (body.category !== undefined) fields.push("category");
	if (values.date !== start.date) fields.push("date");
	if (values.time !== start.time) fields.push("time");
	if (body.description !== undefined) fields.push("description");
	if (body.note !== undefined) fields.push("note");
	return fields;
}

/** The dialog field a refusal's path belongs under (BR-F03-48). */
export const SERVER_FIELDS: Record<DialogField, EntryField> = {
	type: "type",
	amountMinor: "amount",
	goalId: "goal",
	payee: "payee",
	category: "category",
	occurredOn: "date",
	occurredAt: "time",
	description: "description",
	note: "note",
};
