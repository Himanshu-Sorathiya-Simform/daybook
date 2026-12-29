import { startOfMinute } from "date-fns";

import { amountMessage, formatAmountInput, parseAmount } from "@/lib/amount";
import { moneyOf } from "@/lib/budgets/labels";
import { lastDayOf, monthOf, shiftMonth } from "@/lib/budgets/months";
import { formatDateYear, formatMonth, formatShortDate } from "@/lib/date-format";
import type { GoalItem, GoalSummary } from "@/lib/goals/answers";
import { goalFigures, remainingMinor } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import { GOAL_MESSAGES } from "@/lib/goals/messages";
import { TARGET_MONTHS_AHEAD } from "@/lib/goals/model";
import {
	type GoalCreateInput,
	type GoalEditInput,
	goalEditSchema,
	targetDateIssue,
} from "@/lib/goals/schemas";
import { divideUp } from "@/lib/money";
import { normalizeText } from "@/lib/text";
import { todayIn } from "@/lib/time";
import { BLANK, type GoalPreset, type PlanKind } from "./ideas";
import { type GoalLook, lookText, suggestLook } from "./look";

/** The Goal form's logic (BR-F06-27): what it opens with, what its boxes mean, what each says,
 * and what it sends. The figures are the server's own functions (BR-F06-29). */

/** The form's values (D-169). Amounts are the text as typed. */
export type FormValues = {
	name: string;
	/** `null` while the icon and color are only suggested from the name. */
	look: GoalLook | null;
	target: string;
	plan: PlanKind;
	date: string;
	monthly: string;
	opening: string;
};

/** The fields that show a message. */
export type FormField =
	"name" | "look" | "target" | "plan" | "date" | "monthly" | "opening";
export type FormMessages = Partial<Record<FormField, string>>;

/** How far ahead "Reach it by" starts: the end of the month this many months on. */
const START_MONTHS = 6;

/** The values the form opens with: an idea's or none for New Goal, else the Goal's own. `atDate`
 * starts on a date whatever the Goal has, as Set a date asks. */
export function startValues(
	goal: GoalItem | null,
	{ preset = BLANK, atDate = false }: { preset?: GoalPreset; atDate?: boolean },
	f: GoalFormats,
): FormValues {
	const date = lastDayOf(shiftMonth(monthOf(f.today), START_MONTHS));
	if (goal === null)
		return {
			name: preset.name,
			look: preset.look,
			target:
				preset.targetMinor === null ?
					""
				:	formatAmountInput(preset.targetMinor, f),
			plan: preset.plan,
			date,
			monthly: "",
			opening: "",
		};
	return {
		name: goal.name,
		look: { icon: goal.icon, color: goal.color },
		target: formatAmountInput(goal.targetMinor, f),
		plan: atDate || goal.targetDate !== null ? "date" : "none",
		date: goal.targetDate ?? date,
		monthly: "",
		opening: "",
	};
}

/** What the boxes come to. An amount that cannot be read is `null`. */
export type FormReading = {
	look: GoalLook;
	targetMinor: number | null;
	/** What New Goal starts with; 0 with none, or one it cannot take. */
	openingMinor: number;
	monthlyMinor: number | null;
	/** What is left to save, once the target can be read. */
	remainingMinor: number | null;
	/** How many months the monthly amount takes. */
	months: number | null;
	/** The date the plan gives, `null` for none. */
	targetDate: string | null;
};

const read = (text: string, f: GoalFormats): number | null => {
	const amount = parseAmount(text, f);
	return amount.ok ? amount.minor : null;
};

const isTooLong = ({ months }: FormReading) =>
	months !== null && months > TARGET_MONTHS_AHEAD;

export function readForm(
	values: FormValues,
	goal: GoalItem | null,
	f: GoalFormats,
): FormReading {
	const targetMinor = read(values.target, f);
	const typed = goal === null ? (read(values.opening, f) ?? 0) : 0;
	const openingMinor = targetMinor !== null && typed > targetMinor ? 0 : typed;
	const monthlyMinor = read(values.monthly, f);
	const remaining =
		targetMinor === null ? null : (
			remainingMinor((goal?.progressMinor ?? 0) + openingMinor, targetMinor)
		);
	const months =
		values.plan === "amount" && monthlyMinor !== null && remaining ?
			divideUp(remaining, monthlyMinor)
		:	null;
	let targetDate: string | null = null;
	if (values.plan === "date") targetDate = values.date;
	else if (months !== null && months <= TARGET_MONTHS_AHEAD)
		targetDate = lastDayOf(shiftMonth(monthOf(f.today), months));
	return {
		look: values.look ?? suggestLook(values.name),
		targetMinor,
		openingMinor,
		monthlyMinor,
		remainingMinor: remaining,
		months,
		targetDate,
	};
}

/** The message under each field (F06 section 8), in the words the server uses. A date that is
 * the stored one is not judged again (BR-F06-05). The monthly amount is not needed once there
 * is nothing left to save. */
export function formMessages(
	values: FormValues,
	goal: GoalItem | null,
	f: GoalFormats,
): FormMessages {
	const reading = readForm(values, goal, f);
	const messages: FormMessages = {};
	const amountIssue = (text: string) => {
		const amount = parseAmount(text, f);
		return amount.ok ? null : amountMessage(amount.error, f);
	};
	const says = (field: FormField, message: string | null | undefined) => {
		if (message) messages[field] = message;
	};
	says(
		"name",
		goalEditSchema.safeParse({ name: values.name }).error?.issues[0]?.message,
	);
	says("target", amountIssue(values.target));
	if (values.plan === "date" && values.date !== goal?.targetDate)
		says("date", targetDateIssue(values.date, f.today));
	if (values.plan === "amount" && reading.remainingMinor !== 0)
		says(
			"monthly",
			isTooLong(reading) ?
				GOAL_MESSAGES.monthlyTooSmall
			:	amountIssue(values.monthly),
		);
	if (goal === null && values.opening.trim() !== "") {
		const opening = read(values.opening, f);
		const isOver =
			opening !== null
			&& reading.targetMinor !== null
			&& opening > reading.targetMinor;
		says(
			"opening",
			isOver ? GOAL_MESSAGES.openingOverTarget : amountIssue(values.opening),
		);
	}
	return messages;
}

/** "Was …" for each value of an Edit that is no longer the Goal's own (BR-F06-27). The date's
 * goes under the box of the plan that shows. */
export function wasHints(
	values: FormValues,
	goal: GoalItem | null,
	f: GoalFormats,
): FormMessages {
	if (goal === null) return {};
	const { look, targetMinor, targetDate } = readForm(values, goal, f);
	const hints: FormMessages = {};
	const name = normalizeText(values.name);
	if (name.ok && name.value !== goal.name) hints.name = `Was ${goal.name}`;
	if (look.icon !== goal.icon || look.color !== goal.color)
		hints.look = `Was ${lookText(goal)}`;
	if (targetMinor !== null && targetMinor !== goal.targetMinor)
		hints.target = `Was ${moneyOf(goal.targetMinor, f)}`;
	if (targetDate !== goal.targetDate) {
		const box = { date: "date", amount: "monthly", none: "plan" } as const;
		hints[box[values.plan]] =
			goal.targetDate === null ?
				"Was no date"
			:	`Was ${formatDateYear(goal.targetDate, f)}`;
	}
	return hints;
}

/** The hint of "Already saved some?", with the figure when there is one (BR-F06-27). */
export function openingHint(unallocatedMinor: number, f: GoalFormats): string {
	const from = "Added today from your unallocated savings";
	return unallocatedMinor > 0 ?
			`${from}, ${moneyOf(unallocatedMinor, f)}.`
		:	`${from}.`;
}

/** What the plan means: `lead` is the emphasized start, `rest` what follows. */
export type PlanMeaning = { lead: string; rest: string };

/** What a Goal's boxes would make of it, by the server's rules. */
function previewFigures(
	reading: FormReading & { targetMinor: number },
	goal: GoalItem | null,
	f: GoalFormats,
) {
	const { targetMinor, targetDate, openingMinor } = reading;
	return goalFigures(
		{
			state: "active",
			targetMinor,
			targetDate,
			// Only a pace reads it, and the form shows none.
			createdAt: goal?.createdAt ?? `${f.today}T12:00:00.000Z`,
		},
		{
			progressMinor: goal?.progressMinor ?? openingMinor,
			addedThisMonthMinor: goal?.addedThisMonthMinor ?? openingMinor,
			recentMonthsMinor: [],
		},
		f,
	);
}

/** " Your other Goals need ₹6,250.00 a month, so that's ₹16,250.00 in all. You've kept about
 * ₹61,391.50 a month lately.", each when it applies. `monthly` is what this Goal takes. */
function besidesText(
	monthly: number | null,
	{
		others,
		keptMonthlyMinor,
	}: { others: readonly GoalItem[] } & Pick<GoalSummary, "keptMonthlyMinor">,
	f: GoalFormats,
): string {
	const need = others
		.filter((goal) => goal.requiredStatus === "monthly" && !goal.locked)
		.reduce((sum, goal) => sum + (goal.requiredMonthlyMinor as number), 0);
	const lines: string[] = [];
	if (monthly !== null && need > 0)
		lines.push(
			`Your other Goals need ${moneyOf(need, f)} a month, so that's ${moneyOf(need + monthly, f)} in all.`,
		);
	if (keptMonthlyMinor !== null && keptMonthlyMinor > 0)
		lines.push(
			`You've kept about ${moneyOf(keptMonthlyMinor, f)} a month lately.`,
		);
	return lines.join(" ");
}

/**
 * What the plan means (BR-F06-27), once the target is valid; `null` while a message says what is
 * wrong with the plan instead. `items` and `summary` are the page's Goals. A monthly amount is
 * counted as typed beside what the other Goals need, though its last month may take less.
 */
export function planMeaning(
	values: FormValues,
	goal: GoalItem | null,
	{
		items,
		summary,
	}: {
		items: readonly GoalItem[];
		summary: Pick<GoalSummary, "keptMonthlyMinor">;
	},
	f: GoalFormats,
): PlanMeaning | null {
	const reading = readForm(values, goal, f);
	const { targetMinor, monthlyMinor, months, targetDate } = reading;
	if (targetMinor === null) return null;
	const figures = previewFigures({ ...reading, targetMinor }, goal, f);
	if (figures.requiredStatus === "reached")
		return {
			lead: "You already have this much. It will be ready to mark as completed.",
			rest: "",
		};
	if (values.plan === "none")
		return {
			lead: "",
			rest: "No date and no monthly amount. Daybook shows when you'd reach it at your own pace.",
		};
	const messages = formMessages(values, goal, f);
	const besides = (monthly: number | null) =>
		besidesText(
			monthly,
			{
				others: items.filter((each) => each.id !== goal?.id),
				keptMonthlyMinor: summary.keptMonthlyMinor,
			},
			f,
		);
	if (values.plan === "amount") {
		if (isTooLong(reading)) return null;
		if (monthlyMinor === null || months === null || targetDate === null)
			return { lead: "", rest: "Enter an amount to see the date." };
		const count = months === 1 ? "1 month" : `${months} months`;
		return {
			lead: `${count} at ${moneyOf(monthlyMinor, f)}, so you reach it by ${formatDateYear(targetDate, f)}.`,
			rest: besides(monthlyMinor),
		};
	}
	if (messages.date !== undefined) return null;
	switch (figures.requiredStatus) {
		case "passed":
			return { lead: "Target date passed.", rest: "" };
		case "dueThisMonth":
			return {
				lead: `${moneyOf(figures.remainingMinor, f)} by ${formatShortDate(values.date, f)}.`,
				rest: besides(null),
			};
		default: {
			const monthly = figures.requiredMonthlyMinor as number;
			const next = formatMonth(shiftMonth(monthOf(f.today), 1), f, "name");
			const need = `${moneyOf(monthly, f)} a month from ${next}`;
			const now = figures.startNowMinor ?? 0;
			return {
				lead:
					now > 0 ?
						`${need}, or ${moneyOf(now, f)} if you also add this month.`
					:	`${need}.`,
				rest: besides(monthly),
			};
		}
	}
}

/** The body of New Goal (F06 section 11), or `null` while the target cannot be read. The opening
 * amount is dated now, in whole minutes as every Transaction is (BR-F03-06). */
export function createBody(
	values: FormValues,
	{ id, openingId, now }: { id: string; openingId: string; now: Date },
	f: GoalFormats,
): GoalCreateInput | null {
	const { look, targetMinor, openingMinor, targetDate } = readForm(
		values,
		null,
		f,
	);
	if (targetMinor === null) return null;
	const at = now.toISOString();
	return {
		id,
		name: values.name,
		targetMinor,
		currency: f.currency,
		targetDate,
		...look,
		createdAt: at,
		...(openingMinor > 0 ?
			{
				opening: {
					id: openingId,
					amountMinor: openingMinor,
					occurredAt: startOfMinute(now).toISOString(),
					occurredOn: todayIn(f.timezone, now),
				},
			}
		:	{}),
	};
}

/** The body of an Edit: only what changed (BR-F06-03), or `null` when nothing did. */
export function editBody(
	values: FormValues,
	goal: GoalItem,
	f: GoalFormats,
): GoalEditInput | null {
	const { look, targetMinor, targetDate } = readForm(values, goal, f);
	const name = normalizeText(values.name);
	const body: GoalEditInput = {
		...(name.ok && name.value !== goal.name ? { name: name.value } : {}),
		...(targetMinor !== null && targetMinor !== goal.targetMinor ?
			{ targetMinor, currency: f.currency }
		:	{}),
		...(targetDate === goal.targetDate ? {} : { targetDate }),
		...(look.icon === goal.icon ? {} : { icon: look.icon }),
		...(look.color === goal.color ? {} : { color: look.color }),
	};
	return Object.keys(body).length === 0 ? null : body;
}

/** The server's messages under the boxes they are about, and the first of the rest as the
 * form's own line. A date the monthly amount gave is said under that amount. */
export function placeMessages(
	fields: Record<string, string>,
	plan: PlanKind,
): { fields: FormMessages; line: string | null } {
	const boxes: Record<string, FormField> = {
		name: "name",
		targetMinor: "target",
		// "No plan" shows no box for it.
		...(plan === "none" ?
			{}
		:	{ targetDate: plan === "amount" ? "monthly" : "date" }),
		"opening.amountMinor": "opening",
	};
	const placed: FormMessages = {};
	let line: string | null = null;
	for (const [path, message] of Object.entries(fields)) {
		const box = boxes[path];
		if (box) placed[box] = message;
		else line ??= message;
	}
	return { fields: placed, line };
}
