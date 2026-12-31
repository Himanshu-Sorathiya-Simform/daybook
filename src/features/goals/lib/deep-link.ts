/** "See 3 Transactions" (BR-F06-23): the Transactions page filtered to one Goal. */
export const goalTransactionsHref = (id: string): string =>
	`/transactions?goal=${encodeURIComponent(id)}`;
