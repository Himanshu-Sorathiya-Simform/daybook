"use client";

import { Money } from "@/components/data/Money";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TextLink } from "@/components/navigation/TextLink";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { WIDGET_TEXT } from "../lib/messages";
import { monthlyCostLine, renewalRows } from "../lib/upcoming";
import { WidgetFrame } from "./WidgetFrame";

export type UpcomingWidgetProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * Coming up (BR-F08-14, D-633): the next renewals from today, one for each Subscription: its
 * name, its next due date (with the year only when it is not this one) and its amount, and
 * below them the monthly cost across all the Subscriptions. Without a renewal it says so. The
 * action opens Subscriptions.
 */
export function UpcomingWidget({ data, locale }: Readonly<UpcomingWidgetProps>) {
	const rows = renewalRows(data.subscriptions.upcoming, locale);
	return (
		<WidgetFrame
			title={widgetTitle("upcoming")}
			action={
				<TextLink
					href="/subscriptions"
					className="hover:text-accent-hover hover:decoration-1"
				>
					{WIDGET_TEXT.subscriptions}
				</TextLink>
			}
		>
			{rows.length === 0 ?
				<EmptyState
					compact
					title={DASHBOARD_MESSAGES.noRenewals}
				/>
			:	<div className="flex flex-col gap-2.5">
					<ul className="flex flex-col gap-2.5">
						{rows.map((row) => (
							<li
								key={row.id}
								className="flex items-baseline gap-2.5"
							>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-body truncate font-medium">
										{row.name}
									</span>
									<span className="text-caption text-ink-2">
										{row.date}
									</span>
								</span>
								<b className="shrink-0 font-semibold">
									<Money
										minor={row.amountMinor}
										currency={locale.currency}
										numberLocale={locale.numberLocale}
									/>
								</b>
							</li>
						))}
					</ul>
					<p className="text-caption text-ink-2 border-line border-t pt-2.5">
						{monthlyCostLine(data.subscriptions, locale)}
					</p>
				</div>
			}
		</WidgetFrame>
	);
}
