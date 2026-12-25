"use client";

import { Link as AriaLink } from "react-aria-components";

import { GroupHeader } from "@/components/data/GroupHeader";
import { TransactionRow } from "@/components/data/TransactionRow";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TextLink } from "@/components/navigation/TextLink";
import { firstDayOf, lastDayOf } from "@/lib/budgets/months";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMonth } from "@/lib/date-format";
import { widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { rowDisplay, rowName } from "@/lib/transactions/labels";
import { transactionsHref } from "@/lib/transactions/url";
import { noTransactionsIn, WIDGET_TEXT } from "../lib/messages";
import { recentGroups, recentRowHref } from "../lib/recent";
import { WidgetFrame } from "./WidgetFrame";

export type RecentWidgetProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * Recent Transactions (BR-F08-16): the month's 8 newest Transactions in the list's order,
 * grouped by day with F03's group header and totals, in the compact row so the 8 fit the
 * widget's height (D-655). A row opens the Transactions page with that row selected; "View all"
 * opens the month's Transactions. A month without Transactions says so.
 */
export function RecentWidget({ data, locale }: Readonly<RecentWidgetProps>) {
	const groups = recentGroups(data.recent, locale);
	return (
		<WidgetFrame
			title={widgetTitle("recent")}
			action={
				<TextLink
					className="hover:text-accent-hover hover:decoration-1"
					href={transactionsHref(
						{ from: firstDayOf(data.month), to: lastDayOf(data.month) },
						data.currency,
					)}
				>
					{WIDGET_TEXT.viewAll}
				</TextLink>
			}
		>
			{groups.length === 0 ?
				<EmptyState
					compact
					title={noTransactionsIn(formatMonth(data.month, locale, "long"))}
				/>
			:	groups.map((group) => (
					<div key={group.key}>
						<GroupHeader
							label={group.label}
							figures={group.figures}
						/>
						<ul>
							{group.rows.map((row) => {
								const shown = rowDisplay(row, "day", locale);
								return (
									<li key={row.id}>
										<AriaLink
											href={recentRowHref(row.id)}
											aria-label={rowName(shown, locale)}
											className="rounded-control focus-visible:focus-ring hover:bg-soft text-ink -mx-2 block cursor-pointer px-2 font-normal no-underline outline-none hover:no-underline"
										>
											<TransactionRow
												{...shown}
												density="compact"
											/>
										</AriaLink>
									</li>
								);
							})}
						</ul>
					</div>
				))
			}
		</WidgetFrame>
	);
}
