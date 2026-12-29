"use client";

import { PayeeComboBox } from "@/components/forms/PayeeComboBox";
import type { PayeeItem } from "@/lib/transactions/answers";
import { DIALOG_TEXT } from "../lib/dialog";

export type PayeeFieldProps = {
	/** The name as typed. */
	value: string;
	onChange: (value: string) => void;
	/** The payees to list: `payeeChoices` for the text. */
	choices: readonly PayeeItem[];
	/** A payee was chosen: the dialog fills its category and amount (BR-F05-24). */
	onChoose: (item: PayeeItem) => void;
	/** "Filled from your last Netflix expense: …", while it still holds. */
	hint?: string | undefined;
	error?: string | undefined;
	autoFocus?: boolean;
	isDisabled?: boolean;
	className?: string;
};

/** The category of the payee's last expense, which the dialog fills in (BR-F05-24). */
const expenseCategory = (item: PayeeItem) =>
	item.lastExpense?.category ?? item.lastCategory;

/**
 * Add's Name: a text box that lists "Payees you've paid" (BR-F05-24). Any text can be kept as the
 * name; choosing a payee hands it to the dialog, which fills the category and amount of its last
 * expense. Each payee shows that expense's category and how many rows it has, of any type. There
 * is no "Use … as a new payee": a new name is only typed.
 */
export function PayeeField(props: Readonly<PayeeFieldProps>) {
	return (
		<PayeeComboBox
			{...props}
			label={DIALOG_TEXT.name}
			placeholder={DIALOG_TEXT.namePlaceholder}
			heading={DIALOG_TEXT.payeesHeading}
			categoryOf={expenseCategory}
		/>
	);
}
