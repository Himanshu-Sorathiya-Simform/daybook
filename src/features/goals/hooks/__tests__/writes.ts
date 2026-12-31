import type { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";

import { QUERY_ROOTS } from "@/lib/api/query-keys";
import { goalItem } from "@/lib/goals/__tests__/fixtures";

/** What the tests of the Goal writes share. */

export const VACATION = goalItem("vacation", { record: { version: 4 } });
/** Vacation as another device left it. */
export const CHANGED = goalItem("vacation", {
	record: { version: 9, name: "Goa trip" },
});
export const PATH = `/api/goals/${VACATION.id}`;

/** Everything a write can have the app read again, by what it did. */
const R = QUERY_ROOTS;
export const READS = {
	/** An edit, or money alone. */
	same: [R.goals, R.dashboard],
	/** A state, or the choice of editable Goals. */
	state: [R.goals, R.dashboard, R.me],
	/** A create or a delete. */
	count: [R.goals, R.dashboard, R.me, R.profile],
	/** Contributions and withdrawals. */
	goalRows: [R.transactions],
	/** An expense among them. */
	expenseRows: [R.transactions, R.budgets, R.payees, R.subscriptions],
};

/** What the page was told to read again since the last call. */
export function rereads(queryClient: QueryClient) {
	const spy = vi.spyOn(queryClient, "invalidateQueries");
	return () => {
		const roots = spy.mock.calls.map(([filters]) => filters?.queryKey?.[0]);
		spy.mockClear();
		return roots;
	};
}

/** A promise that settles when told to, so a test can look while a request is out. */
export function gate() {
	let open = () => {};
	const passed = new Promise<void>((resolve) => (open = resolve));
	return { passed, open: () => open() };
}
