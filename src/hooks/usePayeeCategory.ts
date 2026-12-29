import { useState } from "react";

import type { CategoryKey } from "@/lib/categories";
import type { PayeeItem } from "@/lib/transactions/answers";
import { categoriesFor, type TxnType } from "@/lib/transactions/model";

export type PayeeCategoryOptions = {
	/** The type as it stands, whose categories a payee may fill. */
	typeNow: () => TxnType;
	setPayee: (payee: string) => void;
	setCategory: (category: CategoryKey) => void;
};

/**
 * A Transaction's Payee and Category working together (BR-F03-45, D-89), in the entry dialog and
 * where a Goal's money was spent (D-698): choosing a payee from the list fills the payee and its
 * last category when that fits the type, and `hint` says so, "From your last Swiggy
 * Transaction", until the category changes by hand. `expanded` is whether the category tiles
 * show them all.
 */
export function usePayeeCategory({
	typeNow,
	setPayee,
	setCategory,
}: PayeeCategoryOptions) {
	const [filledFrom, setFilledFrom] = useState<string | null>(null);
	const [expanded, setExpanded] = useState(false);

	/** A payee chosen from the list: it fills the payee, and its last category when that fits
	 * the type, replacing one already chosen. */
	const choosePayee = (item: PayeeItem) => {
		setPayee(item.payee);
		if (!categoriesFor(typeNow()).includes(item.lastCategory)) return;
		setCategory(item.lastCategory);
		setFilledFrom(item.payee);
	};

	return {
		choosePayee,
		hint:
			filledFrom === null ? undefined : (
				`From your last ${filledFrom} Transaction`
			),
		/** The category was chosen by hand: the hint goes. */
		forget: () => setFilledFrom(null),
		/** The fields start clean again. */
		reset: () => {
			setFilledFrom(null);
			setExpanded(false);
		},
		expanded,
		setExpanded,
	};
}
