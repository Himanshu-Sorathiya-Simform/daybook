import { z } from "zod";

import { lastDayOf, monthOf, shiftMonth } from "@/lib/budgets/months";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { type CurrencyCode, maxMinor } from "@/lib/currency";
import { uuidV7Time } from "@/lib/ids";
import type { FieldIssue } from "@/lib/subscriptions/rules";
import { INSTANT_WINDOW, instantProblem } from "@/lib/subscriptions/schemas";
import { textSchema } from "@/lib/text";
import {
	checkAmountAndDate,
	largestAmountMessage,
	TRANSACTION_FIELDS,
	TRANSACTION_MESSAGES,
} from "@/lib/transactions/schemas";

import { GOAL_MESSAGES as M } from "./messages";
import {
	GOAL_COLORS,
	GOAL_ICONS,
	GOAL_STATES,
	MAX_ITEMS,
	TARGET_MONTHS_AHEAD,
} from "./model";

/** The request bodies of F06 section 11, and the windows that need the request clock. A body
 * schema checks shape, text and amounts. What needs the stored Goal, its money or the clock
 * stays with the server (BR-P2-43). */

const { id, amountMinor, currency, instant, occurredAt, date } = TRANSACTION_FIELDS;

const name = textSchema({
	max: 60,
	messages: { required: M.nameRequired, tooLong: M.nameTooLong },
});
const icon = z.enum(GOAL_ICONS, { error: M.icon });
const color = z.enum(GOAL_COLORS, { error: M.color });
const version = z.number({ error: M.version }).int({ error: M.version }).min(1, {
	error: M.version,
});

const setByDaybook = z.never({ error: M.systemField }).optional();

/** Fields only Daybook sets or derives, refused by name rather than as unknown keys. */
const SYSTEM_FIELDS = {
	completedAt: setByDaybook,
	completedMinor: setByDaybook,
	archivedAt: setByDaybook,
	keepEditable: setByDaybook,
	demo: setByDaybook,
	version: setByDaybook,
	updatedAt: setByDaybook,
	progressMinor: setByDaybook,
	locked: setByDaybook,
};

type Path = (string | number)[];

// Zod skips an object's own checks once a field has the wrong type, so the checks below read
// fields of the right type, though a text or amount rule may already have refused their value.

function addIssue(ctx: z.RefinementCtx, path: Path, message: string) {
	ctx.addIssue({ code: "custom", message, path });
}

/** The target against the currency's largest amount (MON-5), when both passed their own rules. */
function checkTarget(
	target: number | undefined,
	code: CurrencyCode | undefined,
	path: Path,
	ctx: z.RefinementCtx,
) {
	if (!Number.isSafeInteger(target) || !currency.safeParse(code).success) return;
	if ((target as number) > maxMinor(code as CurrencyCode))
		addIssue(ctx, path, largestAmountMessage(code as CurrencyCode));
}

/** Refuses an id used twice in one request, at the later one's path (BR-F06-44). */
function checkDistinct(
	ids: readonly { value: string; path: Path }[],
	message: string,
	ctx: z.RefinementCtx,
) {
	const seen = new Set<string>();
	for (const { value, path } of ids) {
		if (seen.has(value)) addIssue(ctx, path, message);
		seen.add(value);
	}
}

/**
 * `POST /api/goals` (F06 section 11). `opening` is a first contribution written with the Goal, at
 * most its target (BR-F06-41). The windows of `id`, `createdAt` and `targetDate` need the clock:
 * `goalWindowIssues`; the opening amount's date window is F03's, on the server.
 */
export const goalCreateSchema = z
	.strictObject({
		id,
		name,
		targetMinor: amountMinor,
		currency,
		targetDate: date.nullish().transform((value) => value ?? null),
		icon,
		color,
		createdAt: instant,
		opening: z
			.strictObject({ id, amountMinor, occurredAt, occurredOn: date })
			.optional(),
		state: setByDaybook,
		...SYSTEM_FIELDS,
	})
	.superRefine((body, ctx) => {
		checkTarget(body.targetMinor, body.currency, ["targetMinor"], ctx);
		if (!body.opening) return;
		const { opening } = body;
		// The currency is left out: the target's own limit is the opening amount's too.
		checkAmountAndDate(
			{ occurredAt: opening.occurredAt, occurredOn: opening.occurredOn },
			ctx,
			["opening"],
		);
		if (opening.amountMinor > body.targetMinor)
			addIssue(ctx, ["opening", "amountMinor"], M.openingOverTarget);
	})
	.transform(
		({
			id,
			name,
			targetMinor,
			currency,
			targetDate,
			icon,
			color,
			createdAt,
			opening,
		}) => ({
			id,
			name,
			targetMinor,
			currency,
			targetDate,
			icon,
			color,
			createdAt,
			opening: opening ?? null,
		}),
	);
export type GoalCreateBody = z.output<typeof goalCreateSchema>;
/** What a client sends, before the schema fills its defaults. */
export type GoalCreateInput = z.input<typeof goalCreateSchema>;

/** The values an edit may change, as an edit sends them and an Undo puts them back. */
const EDITABLE = {
	name: name.optional(),
	targetMinor: amountMinor.optional(),
	currency: currency.optional(),
	targetDate: date.nullable().optional(),
	icon: icon.optional(),
	color: color.optional(),
};

type EditableValues = {
	name?: string | undefined;
	targetMinor?: number | undefined;
	currency?: CurrencyCode | undefined;
	targetDate?: string | null | undefined;
	icon?: string | undefined;
	color?: string | undefined;
};

/** At least one value, and a target that brings its currency (BR-F06-21). A currency alone
 * changes nothing. */
function checkEditable(body: EditableValues, ctx: z.RefinementCtx) {
	const { currency: code, ...values } = body;
	if (Object.values(values).every((value) => value === undefined))
		addIssue(ctx, [], M.nothingToChange);
	if (body.targetMinor !== undefined && code === undefined)
		addIssue(ctx, ["currency"], M.currencyWithAmount);
	checkTarget(body.targetMinor, code, ["targetMinor"], ctx);
}

/** `PATCH /api/goals/[id]` with the values that changed (BR-F06-03). Whether a new target date
 * is allowed depends on the stored one: `targetDateIssue`. */
export const goalEditSchema = z
	.strictObject({
		...EDITABLE,
		id: setByDaybook,
		createdAt: z.never({ error: M.createdAtFixed }).optional(),
		...SYSTEM_FIELDS,
	})
	.superRefine(checkEditable);
export type GoalEditBody = z.output<typeof goalEditSchema>;
export type GoalEditInput = z.input<typeof goalEditSchema>;

/** Where money taken out goes (BR-F06-25). An expense has the withdrawal's amount and date. */
const destination = z.discriminatedUnion(
	"kind",
	[
		z.strictObject({ kind: z.literal("unallocated") }),
		z.strictObject({
			kind: z.literal("expense"),
			id,
			payee: textSchema({
				max: 80,
				messages: { required: TRANSACTION_MESSAGES.payeeRequired },
			}),
			category: z.enum(EXPENSE_CATEGORIES, {
				error: TRANSACTION_MESSAGES.categoryRequired,
			}),
		}),
		z.strictObject({
			kind: z.literal("goal"),
			id,
			goalId: TRANSACTION_FIELDS.goalId,
		}),
	],
	{ error: M.toKind },
);
export type GoalDestination = z.output<typeof destination>;

/** The withdrawal of a take-out, and where its money goes. */
const TAKE_OUT = {
	withdrawalId: id,
	amountMinor,
	currency,
	occurredAt,
	occurredOn: date,
	createdAt: instant,
	to: destination,
};

type TakeOut = {
	withdrawalId: string;
	amountMinor: number;
	currency: CurrencyCode;
	occurredAt: string;
	occurredOn: string;
	to: GoalDestination;
};

function checkTakeOut(body: TakeOut, ctx: z.RefinementCtx, at: Path = []) {
	checkAmountAndDate(body, ctx, at);
	const ids = [{ value: body.withdrawalId, path: [...at, "withdrawalId"] }];
	if ("id" in body.to) ids.push({ value: body.to.id, path: [...at, "to", "id"] });
	checkDistinct(ids, M.idsDiffer, ctx);
}

/** `POST /api/goals/[id]/take-out` (BR-F06-25). That `to.goalId` is another Goal than the path's
 * is the server's to check. */
export const goalTakeOutSchema = z
	.strictObject(TAKE_OUT)
	.superRefine((body, ctx) => checkTakeOut(body, ctx));
export type GoalTakeOutBody = z.output<typeof goalTakeOutSchema>;
export type GoalTakeOutInput = z.input<typeof goalTakeOutSchema>;

const alone = z.never({ error: M.stateAlone }).optional();

/**
 * `PATCH /api/goals/[id]` with a state change (BR-F06-10, BR-F06-43): `{ state, changedAt,
 * money? }`. An absent `money` keeps the money in the Goal. Reopen takes none, and the values of
 * an edit are refused beside it.
 */
export const goalStateSchema = z
	.strictObject({
		state: z.enum(GOAL_STATES, { error: M.state }),
		changedAt: instant,
		money: z
			.discriminatedUnion(
				"kind",
				[
					z.strictObject({ kind: z.literal("keep") }),
					z.strictObject({ kind: z.literal("take-out"), ...TAKE_OUT }),
				],
				{ error: M.moneyKind },
			)
			.optional(),
		name: alone,
		targetMinor: alone,
		currency: alone,
		targetDate: alone,
		icon: alone,
		color: alone,
	})
	.superRefine((body, ctx) => {
		if (body.money === undefined) return;
		if (body.state === "active") addIssue(ctx, ["money"], M.noMoneyToMove);
		else if (body.money.kind === "take-out")
			checkTakeOut(body.money, ctx, ["money"]);
	})
	.transform(({ state, changedAt, money }) => ({
		state,
		changedAt,
		takeOut: money?.kind === "take-out" ? money : null,
	}));
export type GoalStateBody = z.output<typeof goalStateSchema>;
export type GoalStateInput = z.input<typeof goalStateSchema>;

const STATE_FIELDS = ["state", "changedAt", "money"] as const;

/** Whether a PATCH body asks for a state change, which `goalStateSchema` reads; any other body
 * is an edit for `goalEditSchema`. One with both kinds of field is a state change, and is
 * refused there. */
export function isStateChange(input: unknown): boolean {
	return (
		typeof input === "object"
		&& input !== null
		&& STATE_FIELDS.some((field) => field in input)
	);
}

/** `POST /api/goals/share` (BR-F06-26): 1 to 50 items, each with its own Goal and id, on one
 * date. */
export const goalShareSchema = z
	.strictObject({
		items: z
			.array(
				z.strictObject({
					id,
					goalId: TRANSACTION_FIELDS.goalId,
					amountMinor,
				}),
				{ error: M.shareEmpty },
			)
			.min(1, { error: M.shareEmpty })
			.max(MAX_ITEMS, { error: M.shareTooMany }),
		currency,
		occurredAt,
		occurredOn: date,
		createdAt: instant,
	})
	.superRefine((body, ctx) => {
		const { items, currency, occurredAt, occurredOn } = body;
		checkAmountAndDate({ occurredAt, occurredOn }, ctx);
		for (const [index, item] of items.entries()) {
			checkAmountAndDate({ amountMinor: item.amountMinor, currency }, ctx, [
				"items",
				index,
			]);
		}
		const at = (field: "id" | "goalId") =>
			items.map((item, index) => ({
				value: item[field],
				path: ["items", index, field],
			}));
		checkDistinct(at("goalId"), M.shareGoalTwice, ctx);
		checkDistinct(at("id"), M.idsDiffer, ctx);
	});
export type GoalShareBody = z.output<typeof goalShareSchema>;
export type GoalShareInput = z.input<typeof goalShareSchema>;

/** The state a Goal had before a change, whose fields go together as in F06 section 3. */
const EARLIER_STATES = [
	z.strictObject({
		state: z.literal("active"),
		completedAt: z.null(),
		completedMinor: z.null(),
		archivedAt: z.null(),
	}),
	z.strictObject({
		state: z.literal("completed"),
		completedAt: instant,
		completedMinor: amountMinor,
		archivedAt: z.null(),
	}),
	z.strictObject({
		state: z.literal("archived"),
		completedAt: z.null(),
		completedMinor: z.null(),
		archivedAt: instant,
	}),
] as const;
export type GoalEarlierState = z.output<(typeof EARLIER_STATES)[number]>;

/** What Undo puts back: with a `state`, the earlier state; without one, the values an edit
 * changed. The state picks the shape, so a refusal names the field at fault. */
const earlier = z.discriminatedUnion(
	"state",
	[
		...EARLIER_STATES,
		z
			.strictObject({ state: z.undefined().optional(), ...EDITABLE })
			.superRefine(checkEditable),
	],
	{ error: M.previous },
);

/**
 * `POST /api/goals/undo` (BR-F06-32): the Transactions a write created, at their versions, and
 * what the Goal was before it: the values an edit changed, its earlier state, or `null` for a
 * create, whose only Transaction is the opening amount. `goal` is `null` when only money moved.
 */
export const goalUndoSchema = z
	.strictObject({
		transactions: z
			.array(z.strictObject({ id, version }), { error: M.list })
			.max(MAX_ITEMS, { error: M.undoTooMany }),
		goal: z
			.strictObject({
				id,
				version,
				previous: earlier.nullable(),
			})
			.nullable(),
	})
	.superRefine((body, ctx) => {
		const rows = body.transactions;
		checkDistinct(
			rows.map((row, index) => ({
				value: row.id,
				path: ["transactions", index, "id"],
			})),
			M.idsDiffer,
			ctx,
		);
		if (rows.length === 0 && body.goal === null)
			addIssue(ctx, [], M.nothingToUndo);
		if (body.goal?.previous === null && rows.length > 1)
			addIssue(ctx, ["transactions"], M.createUndoRows);
	});
export type GoalUndoBody = z.output<typeof goalUndoSchema>;
export type GoalUndoInput = z.input<typeof goalUndoSchema>;

/** `PUT /api/goals/editable` (BR-F06-13). How many ids, and whether they are active Goals, needs
 * the limit and the Goals: `choiceIssue`. */
export const goalEditableSchema = z.strictObject({
	goalIds: z.array(TRANSACTION_FIELDS.goalId, { error: M.list }),
});
export type GoalEditableBody = z.output<typeof goalEditableSchema>;
export type GoalEditableInput = z.input<typeof goalEditableSchema>;

/** `DELETE /api/goals/[id]` (BR-F06-20, D-692): `{}`, or `{ withTransactions: true, count }`,
 * where `count` is the number of Transactions the dialog named. */
export const goalDeleteSchema = z
	.strictObject({
		withTransactions: z.boolean({ error: M.boolean }).default(false),
		count: z
			.number({ error: M.count })
			.int({ error: M.count })
			.min(1, { error: M.count })
			.optional(),
	})
	.superRefine((body, ctx) => {
		if (body.withTransactions === true && body.count === undefined)
			addIssue(ctx, ["count"], M.count);
		if (body.withTransactions === false && body.count !== undefined)
			addIssue(ctx, ["count"], M.countAlone);
	});
export type GoalDeleteBody = z.output<typeof goalDeleteSchema>;
export type GoalDeleteInput = z.input<typeof goalDeleteSchema>;

// --- Windows that need the request clock (BR-P2-43) ---------------------------------------------

/** The last target date a Goal may take: the end of the month 360 months ahead (D-691). */
export function targetDateMax(today: string): string {
	return lastDayOf(shiftMonth(monthOf(today), TARGET_MONTHS_AHEAD));
}

/** Why a new target date is refused, or `null` (BR-F06-05): it must be after today and within
 * 30 years. An edit asks only when the date differs from the stored one. */
export function targetDateIssue(
	targetDate: string | null,
	today: string,
): string | null {
	if (targetDate === null) return null;
	if (targetDate <= today) return M.targetDatePast;
	return targetDate > targetDateMax(today) ? M.targetDateTooFar : null;
}

/** A create's windows (BR-F06-01, BR-F06-05, BR-P2-20): `id` and `createdAt` at most 5 minutes
 * ahead of the request clock, and the target date's. */
export function goalWindowIssues(
	body: Pick<GoalCreateBody, "id" | "createdAt" | "targetDate">,
	{ now, today }: { now: Date; today: string },
): FieldIssue[] {
	const issues: FieldIssue[] = [];
	if (uuidV7Time(body.id) > now.getTime() + INSTANT_WINDOW.minutesAhead * 60_000)
		issues.push({ path: ["id"], message: M.idInFuture });
	if (instantProblem(body.createdAt, now) === "future")
		issues.push({ path: ["createdAt"], message: M.createdAtInFuture });
	const targetDate = targetDateIssue(body.targetDate, today);
	if (targetDate !== null)
		issues.push({ path: ["targetDate"], message: targetDate });
	return issues;
}
