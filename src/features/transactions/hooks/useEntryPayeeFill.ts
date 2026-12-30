import { useState } from "react";

import { usePayeeCategory } from "@/hooks/usePayeeCategory";
import { categoriesFor, isGoalType } from "@/lib/transactions/model";
import type { EntryField, EntryType, EntryValues } from "../lib/entry";

export type EntryPayeeFillOptions = {
	/** The type as it stands. */
	typeNow: () => EntryType;
	setType: (type: EntryType) => void;
	setPayee: (payee: string) => void;
	setCategory: (category: EntryValues["category"]) => void;
	/** Clears what the server said about a field once it changes. */
	clear: (field: EntryField) => void;
};

/**
 * The entry dialog's Payee and Category working together (`usePayeeCategory`), with its Type:
 * moving between income and expense or refund clears the category and its hint; expense and
 * refund share theirs (BR-F03-02). A Goal type only hides them, so what they hold is judged when
 * the type leaves it, against the type they were filled for (BR-F03-48).
 */
export function useEntryPayeeFill({
	typeNow,
	setType,
	setPayee,
	setCategory,
	clear,
}: EntryPayeeFillOptions) {
	const fill = usePayeeCategory({
		typeNow,
		setPayee: (payee) => {
			setPayee(payee);
			clear("payee");
		},
		setCategory: (category) => {
			setCategory(category);
			clear("category");
		},
	});

	/** The type before a Goal one, whose categories the hidden category is from. */
	const [filledFor, setFilledFor] = useState<EntryType | null>(null);

	const changeType = (type: EntryType) => {
		const now = typeNow();
		const before = isGoalType(now) ? filledFor : now;
		setType(type);
		if (isGoalType(type)) {
			setFilledFor(before);
			return;
		}
		if (before === null) return;
		if (categoriesFor(before) === categoriesFor(type)) return;
		setCategory(null);
		fill.reset();
	};

	return { ...fill, changeType };
}
