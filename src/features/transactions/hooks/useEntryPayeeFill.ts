import { usePayeeCategory } from "@/hooks/usePayeeCategory";
import { categoriesFor } from "@/lib/transactions/model";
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
 * refund share theirs (BR-F03-02).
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

	const changeType = (type: EntryType) => {
		const before = typeNow();
		setType(type);
		if (categoriesFor(before) === categoriesFor(type)) return;
		setCategory(null);
		fill.reset();
	};

	return { ...fill, changeType };
}
