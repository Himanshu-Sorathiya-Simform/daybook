import { FILTER_TEXT } from "./messages";

/** "1 Transaction", "50 Transactions" (F03 section 8's singular rule). */
export function transactionCount(count: number): string {
	return `${count} ${count === 1 ? "Transaction" : "Transactions"}`;
}

/** The filter sheet's apply button (BR-F03-39): "Show 12 Transactions", "No matches" for none,
 * and "Show Transactions" while the count is on its way. */
export function showLabel(count: number | undefined): string {
	if (count === undefined) return "Show Transactions";
	if (count === 0) return FILTER_TEXT.noMatches;
	return `Show ${transactionCount(count)}`;
}

/** The polite announcement after a page loads (BR-F03-30, D-530): "Loaded 50 more
 * Transactions", or the short last page's own count. */
export function loadedMessage(count: number): string {
	return `Loaded ${count} more ${count === 1 ? "Transaction" : "Transactions"}`;
}
