/** View charges (BR-F05-23): the Transactions page filtered to one Subscription's charges. */
export const chargesHref = (id: string): string =>
	`/transactions?sub=${encodeURIComponent(id)}`;
