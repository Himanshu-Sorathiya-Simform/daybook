import type { DashboardAnswer } from "@/lib/dashboard/answers";
import type { Transaction } from "@/lib/transactions/model";
import { dayLabel, groupFigures, type LabelLocale } from "@/lib/transactions/labels";

/** One day of the Recent Transactions widget (BR-F08-16): F03's group header and its rows. */
export type RecentGroup = {
	/** The day, `YYYY-MM-DD`. */
	key: string;
	/** "Today", "Yesterday · Sun, 1 Nov" or F02's day format (BR-F03-31). */
	label: string;
	/** "In ₹85,000.00 · Out ₹18,000.00", or empty when the day's figures are all zero. */
	figures: string;
	rows: Transaction[];
};

/**
 * The 8 recent Transactions grouped by day, in the list's order (BR-F08-16, BR-F03-29): a
 * group for each run of rows on the same day, with F03's label and the day's totals from the
 * answer's `groups`, which cover the whole day and not only the rows shown (BR-F03-56).
 */
export function recentGroups(
	recent: DashboardAnswer["recent"],
	locale: LabelLocale,
): RecentGroup[] {
	const groups: RecentGroup[] = [];
	for (const row of recent.items) {
		const last = groups.at(-1);
		if (last?.key === row.occurredOn) {
			last.rows.push(row);
			continue;
		}
		const total = recent.groups.find((group) => group.key === row.occurredOn);
		groups.push({
			key: row.occurredOn,
			label: dayLabel(row.occurredOn, locale),
			figures: total ? groupFigures("day", total, locale) : "",
			rows: [row],
		});
	}
	return groups;
}

/** Where a recent row goes (BR-F08-16): the Transactions page with that row selected. */
export const recentRowHref = (id: string) =>
	`/transactions?txn=${encodeURIComponent(id)}`;
