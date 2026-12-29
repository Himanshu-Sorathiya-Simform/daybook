import { payeesOptions } from "@/lib/api/payees";
import { normalizeText } from "@/lib/text";
import type { PayeeItem, PayeesAnswer } from "@/lib/transactions/answers";
import {
	deviceSuggestions,
	payeeQueryText,
	RECENT_COUNT,
} from "@/lib/transactions/suggestions";

/** The payees that have an expense, newest spelling first, as the list orders them: those a
 * Subscription can be filled from (D-451). */
export function paidPayees(answer: PayeesAnswer): PayeeItem[] {
	return answer.items.filter((item) => item.lastExpense !== null);
}

/** The payees Add offers (BR-F05-24, BR-F03-44, D-451): the shared payee list, of which it
 * keeps those with an expense. */
export function paidPayeesOptions() {
	return { ...payeesOptions(), select: paidPayees };
}

/**
 * What the Name combobox lists (BR-F05-24): from the device's list only, with no server search
 * and no "Use … as a new payee". Empty, or only spaces and invisible characters, the first 5;
 * typing, up to 8 whose name matches as F03's payee field matches (BR-F03-45). Text no payee
 * can hold, with a control character or over 80 code points, matches nothing.
 */
export function payeeChoices(
	items: readonly PayeeItem[],
	text: string,
): PayeeItem[] {
	const normalized = normalizeText(text);
	if (normalized.ok && normalized.value === "")
		return items.slice(0, RECENT_COUNT);
	const q = payeeQueryText(text);
	return q === null ? [] : deviceSuggestions(items, q);
}
