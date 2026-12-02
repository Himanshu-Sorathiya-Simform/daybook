"use client";

import { useRouter } from "next/navigation";
import { Link as AriaLink } from "react-aria-components";

import { BudgetBar } from "@/components/data/BudgetBar";
import { CategoryTag } from "@/components/data/CategoryTag";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TextLink } from "@/components/navigation/TextLink";
import { cn } from "@/lib/cn";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { formatMonth } from "@/lib/date-format";
import type { PageLocale } from "@/lib/profile";
import {
	budgetBars,
	budgetsHref,
	budgetsTodayShare,
	budgetsTotal,
	notBudgetedLine,
} from "../lib/budgets";
import { noBudgetsFor, WIDGET_TEXT } from "../lib/messages";
import {
	BUDGET_HEAD,
	BUDGET_LIST,
	BUDGET_NOT_BUDGETED,
	BUDGET_ROW,
	BUDGET_TOTAL,
	BUDGETS_COLUMN,
} from "./budgetsLayout";
import { WidgetFrame } from "./WidgetFrame";

export type BudgetsWidgetProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * Budgets (BR-F08-09): the 5 budgeted categories with the highest utilization, each a bar in
 * F04's state, headline and figures with today's mark in the current month, that opens the
 * month's Transactions in the category. Below them the total of all the month's Budgets, and
 * the categories with spending and no Budget with "Add a Budget". "View all" opens the Budgets
 * page for the month. Without Budgets it says so, with the same action.
 */
export function BudgetsWidget({ data, locale }: Readonly<BudgetsWidgetProps>) {
	const router = useRouter();
	const href = budgetsHref(data.month);
	const bars = budgetBars(data, locale);
	const todayShare = budgetsTodayShare(data, locale.today);
	const total = budgetsTotal(data.budgets.overall, locale);
	const notBudgeted = notBudgetedLine(data.budgets.unbudgeted, locale);

	return (
		<WidgetFrame
			title={widgetTitle("budgets")}
			action={
				<TextLink
					href={href}
					className="hover:text-accent-hover hover:decoration-1"
				>
					{WIDGET_TEXT.viewAll}
				</TextLink>
			}
		>
			{data.budgets.count === 0 ?
				<EmptyState
					compact
					title={noBudgetsFor(formatMonth(data.month, locale, "long"))}
					action={WIDGET_TEXT.addBudget}
					onAction={() => router.push(href)}
				/>
			:	<div className={BUDGETS_COLUMN}>
					<ul className={BUDGET_LIST}>
						{bars.map((bar) => (
							<li key={bar.category}>
								<AriaLink
									href={bar.href}
									aria-label={bar.name}
									className={cn(
										BUDGET_ROW,
										"rounded-control focus-visible:focus-ring hover:bg-soft text-ink cursor-pointer font-normal no-underline outline-none hover:no-underline",
									)}
								>
									<span className={BUDGET_HEAD}>
										<CategoryTag category={bar.category} />{" "}
										<span className="flex-1" />{" "}
										<span
											className={cn(
												"text-body figures font-semibold whitespace-nowrap",
												bar.tone,
											)}
										>
											{bar.headline}
										</span>
									</span>{" "}
									<BudgetBar
										utilizationTenths={bar.utilizationTenths}
										{...(todayShare === undefined ?
											{}
										:	{ todayShare })}
									/>{" "}
									<span className="text-caption text-ink-2 figures">
										{bar.figures}
									</span>
								</AriaLink>
							</li>
						))}
					</ul>
					<div className={BUDGET_TOTAL}>
						<div className="flex min-w-0 flex-col">
							<b className="font-semibold">
								{WIDGET_TEXT.totalBudgeted}
							</b>
							<span className="text-caption text-ink-2 figures whitespace-nowrap">
								{total.of}
							</span>
						</div>
						<span className="flex-1" />
						<b
							className={cn(
								"figures font-semibold whitespace-nowrap",
								total.over && "text-neg",
							)}
						>
							{total.result}
						</b>
					</div>
					{notBudgeted && (
						<div
							className={cn(
								BUDGET_NOT_BUDGETED,
								"text-ink-2 font-normal",
							)}
						>
							<span>{notBudgeted}</span>
							<span className="flex-1" />
							<TextLink
								href={href}
								className="hover:text-accent-hover hover:decoration-1"
							>
								{WIDGET_TEXT.addBudget}
							</TextLink>
						</div>
					)}
				</div>
			}
		</WidgetFrame>
	);
}
