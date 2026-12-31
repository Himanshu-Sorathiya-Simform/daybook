"use client";

import { CategoryTiles } from "@/components/forms/CategoryTiles";
import { ChoiceGroup, type ChoiceGroupOption } from "@/components/forms/ChoiceGroup";
import { PayeeField } from "@/components/forms/PayeeField";
import { Select } from "@/components/forms/Select";
import { usePayeeCategory } from "@/hooks/usePayeeCategory";
import { usePayees } from "@/hooks/usePayees";
import type { ExpenseCategory } from "@/lib/budgets/model";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { categoryTiles } from "@/lib/transactions/category-tiles";
import {
	type DestinationKind,
	type DestinationMessages,
	type DestinationValues,
	kindOf,
	movedPercents,
	targetOf,
} from "../lib/destination";
import { TAKE_OUT_TEXT } from "../lib/messages";
import { BeforeAfter } from "./WhatChanges";

export type MoneyDestinationProps = {
	/** The question over the choices. */
	label: string;
	options: ChoiceGroupOption[];
	values: DestinationValues;
	/** What changed, by its box. */
	onChange: (change: Partial<DestinationValues>) => void;
	messages: { [Box in keyof DestinationMessages]: string | undefined };
	/** The Goals it can move to. */
	others: readonly GoalItem[];
	/** The amount that goes there, or `null` while there is none. */
	amountMinor: number | null;
	formats: GoalFormats;
	isDisabled: boolean;
};

/**
 * Where money taken out of a Goal goes (BR-F06-25, BR-F06-28), with the chosen place's own boxes
 * right under it, in a group with its name. Payee and Category work together as in the entry dialog (D-698).
 */
export function MoneyDestination({
	label,
	options,
	values,
	onChange,
	messages,
	others,
	amountMinor,
	formats,
	isDisabled,
}: Readonly<MoneyDestinationProps>) {
	const kind = kindOf(values, others);
	const place = options.find((option) => option.value === kind)?.label ?? "";
	const target = kind === "goal" ? targetOf(values, others) : null;
	const isMoving = kind === "goal" && (others.length > 1 || amountMinor !== null);
	const detail = () => {
		if (kind === "expense")
			return (
				<Expense {...{ place, values, onChange, messages, isDisabled }} />
			);
		if (isMoving)
			return (
				<Moving
					{...{ place, others, target, amountMinor, formats }}
					{...{ onChange, messages, isDisabled }}
				/>
			);
		return null;
	};
	return (
		<ChoiceGroup
			label={label}
			options={options}
			value={kind}
			onChange={(to) => onChange({ to: to as DestinationKind })}
			isDisabled={isDisabled}
			detail={detail()}
		/>
	);
}

/** The chosen place's name, which names the group of its boxes. */
type Placed = { place: string };

/** Which Goal it moves to, when there are several, and what that does to its percent. */
function Moving({
	place,
	others,
	target,
	amountMinor,
	formats,
	onChange,
	messages,
	isDisabled,
}: Readonly<
	Placed
		& Omit<MoneyDestinationProps, "label" | "options" | "values"> & {
			target: GoalItem | null;
		}
>) {
	return (
		<fieldset
			aria-label={place}
			className="flex min-w-0 flex-col gap-2"
		>
			{others.length > 1 && (
				<Select
					label={TAKE_OUT_TEXT.whichGoal}
					options={others.map(({ id, name }) => ({
						value: id,
						label: name,
					}))}
					value={target?.id ?? null}
					onChange={(id) => onChange({ toGoalId: String(id) })}
					error={messages.toGoalId}
					isDisabled={isDisabled}
				/>
			)}
			{target && amountMinor !== null && (
				<p className="text-caption text-ink-2 figures wrap-anywhere">
					{`${target.name}: `}
					<BeforeAfter {...movedPercents(target, amountMinor, formats)} />
				</p>
			)}
		</fieldset>
	);
}

/** Who was paid and for what (D-698). */
function Expense({
	place,
	values,
	onChange,
	messages,
	isDisabled,
}: Readonly<
	Placed
		& Pick<
			MoneyDestinationProps,
			"values" | "onChange" | "messages" | "isDisabled"
		>
>) {
	const payees = usePayees().data;
	const fill = usePayeeCategory({
		typeNow: () => "expense",
		setPayee: (payee) => onChange({ payee }),
		// It only fills a category an expense can have.
		setCategory: (key) => onChange({ category: key as ExpenseCategory }),
	});
	const { tiles, rest } = categoryTiles(
		"expense",
		payees?.categories,
		values.category,
		fill.expanded,
	);
	return (
		<fieldset
			aria-label={place}
			className="flex min-w-0 flex-col gap-3"
		>
			<PayeeField
				value={values.payee}
				onChange={(payee) => onChange({ payee })}
				onChoose={fill.choosePayee}
				error={messages.payee}
				isDisabled={isDisabled}
			/>
			<CategoryTiles
				tiles={tiles}
				rest={rest}
				isExpanded={fill.expanded}
				onExpandedChange={fill.setExpanded}
				value={values.category}
				onChange={(key) => {
					onChange({ category: key as ExpenseCategory });
					fill.forget();
				}}
				hint={fill.hint}
				error={messages.category}
				isDisabled={isDisabled}
			/>
		</fieldset>
	);
}
