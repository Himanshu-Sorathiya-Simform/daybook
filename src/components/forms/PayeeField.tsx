"use client";

import { PayeeComboBox } from "@/components/forms/PayeeComboBox";
import { usePayeeSuggestions } from "@/hooks/usePayeeSuggestions";
import type { PayeeItem } from "@/lib/transactions/answers";
import { payeeCounter } from "@/lib/transactions/payees";

export type PayeeFieldProps = {
	/** The payee as typed. */
	value: string;
	onChange: (value: string) => void;
	/** A suggestion was chosen: the dialog fills the payee and its category (BR-F03-45). */
	onChoose: (item: PayeeItem) => void;
	error?: string | undefined;
	isDisabled?: boolean;
	className?: string;
};

/**
 * The payee of a Transaction: a text box that also suggests (BR-F03-45, BR-F03-61, D-225).
 * Focused while empty, it lists "Recent and frequent"; typing, "Matches", with "Use “X” as a
 * new payee" last when no suggestion equals the text. The list ends with its keyboard hint, and
 * the counter shows from 61 characters. The entry dialog and a Goal's "I spent it" (D-698) both
 * use it.
 */
export function PayeeField({ value, ...field }: Readonly<PayeeFieldProps>) {
	const { mode, items, exact } = usePayeeSuggestions(value);
	const text = value.trim();
	const offerNew = mode === "matches" && text !== "" && !exact;
	return (
		<PayeeComboBox
			{...field}
			label="Payee"
			placeholder="Who you paid, or who paid you"
			value={value}
			heading={mode === "recent" ? "Recent and frequent" : "Matches"}
			choices={items}
			newPayee={offerNew ? text : null}
			listHint="Up and down to choose · Enter to select · Esc to close"
			counter={payeeCounter(value)}
		/>
	);
}
