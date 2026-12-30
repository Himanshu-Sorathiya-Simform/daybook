import { type ExpenseCategory } from "@/lib/budgets/model";
import { percentOf } from "@/lib/budgets/labels";
import type { GoalItem } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import { goalPercentTenths } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalTakeOutInput } from "@/lib/goals/schemas";
import { textSchema } from "@/lib/text";
import { PAYEE_MAX } from "@/lib/transactions/payees";
import { TRANSACTION_MESSAGES } from "@/lib/transactions/schemas";
import { TAKE_OUT_TEXT } from "./messages";

/** Where money taken out of a Goal goes (BR-F06-25), for Take money out, and for Complete and
 * Archive (BR-F06-28). */

/** Only Complete and Archive offer `keep`: the money stays where it is. */
export type DestinationKind = "unallocated" | "expense" | "goal" | "keep";

export type DestinationValues = {
	to: DestinationKind;
	payee: string;
	category: ExpenseCategory | null;
	toGoalId: string | null;
};
export type DestinationField = "payee" | "category" | "toGoalId";
export type DestinationMessages = Partial<Record<DestinationField, string>>;

/** The Goals money can be moved to, in the page's order: every other active, unlocked one. */
export const otherGoals = (items: readonly GoalItem[], goalId: string): GoalItem[] =>
	items.filter((goal) => goal.id !== goalId && goalAccepts(goal).contribution);

/** Nothing said yet: back to unallocated, and the first other Goal for when it is moved. */
export const startDestination = (
	others: readonly Pick<GoalItem, "id">[],
): DestinationValues => ({
	to: "unallocated",
	payee: "",
	category: null,
	toGoalId: others[0]?.id ?? null,
});

/** The choice that holds: a move falls back to unallocated once no other Goal can take it. */
export const kindOf = (
	{ to }: Pick<DestinationValues, "to">,
	others: readonly unknown[],
): DestinationKind => (to === "goal" && others.length === 0 ? "unallocated" : to);

/** The other Goal the money moves to: the only one there is, else the one chosen, or `null` while
 * that can no longer take it. */
export const targetOf = (
	{ toGoalId }: Pick<DestinationValues, "toGoalId">,
	others: readonly GoalItem[],
): GoalItem | null =>
	(others.length === 1 ? others[0] : others.find((goal) => goal.id === toGoalId))
	?? null;

/** The choices under "Where is it going?". Moving it is left out when no other Goal takes it. */
export function destinationOptions(others: readonly GoalItem[]) {
	const [only] = others;
	return [
		{
			value: "unallocated",
			label: TAKE_OUT_TEXT.unallocated,
			description: TAKE_OUT_TEXT.unallocatedNote,
		},
		{
			value: "expense",
			label: TAKE_OUT_TEXT.expense,
			description: TAKE_OUT_TEXT.expenseNote,
		},
		...(only ?
			[
				{
					value: "goal",
					label:
						others.length === 1 ?
							`To ${only.name}`
						:	TAKE_OUT_TEXT.anotherGoal,
					description: TAKE_OUT_TEXT.goalNote,
				},
			]
		:	[]),
	];
}

const payeeSchema = textSchema({
	max: PAYEE_MAX,
	messages: { required: TRANSACTION_MESSAGES.payeeRequired },
});

/** The messages of the chosen place's own boxes, in F03's words. */
export function destinationMessages(
	values: DestinationValues,
	others: readonly GoalItem[],
): DestinationMessages {
	const messages: DestinationMessages = {};
	const kind = kindOf(values, others);
	if (kind === "expense") {
		const payee = payeeSchema.safeParse(values.payee).error?.issues[0]?.message;
		if (payee !== undefined) messages.payee = payee;
		if (values.category === null)
			messages.category = TRANSACTION_MESSAGES.categoryRequired;
	}
	if (kind === "goal" && targetOf(values, others) === null)
		messages.toGoalId = TRANSACTION_MESSAGES.goalRequired;
	return messages;
}

/** `to` of the request, or `null` while its own boxes are not filled in, and for `keep`, which
 * takes nothing out. `id` is the second
 * Transaction's. */
export function destinationBody(
	values: DestinationValues,
	others: readonly GoalItem[],
	id: string,
): GoalTakeOutInput["to"] | null {
	const { payee, category } = values;
	switch (kindOf(values, others)) {
		case "keep":
			return null;
		case "unallocated":
			return { kind: "unallocated" };
		case "expense":
			return category === null ? null : (
					{ kind: "expense", id, payee, category }
				);
		case "goal": {
			const target = targetOf(values, others);
			return target && { kind: "goal", id, goalId: target.id };
		}
	}
}

/** The other Goal's percent before and after `amountMinor` moved to it. */
export const movedPercents = (
	target: GoalItem,
	amountMinor: number,
	f: GoalFormats,
): { before: string; after: string } => ({
	before: percentOf(target.percentTenths, f),
	after: percentOf(
		goalPercentTenths(target.progressMinor + amountMinor, target.targetMinor),
		f,
	),
});
