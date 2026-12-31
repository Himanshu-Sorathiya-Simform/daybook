"use client";

import { Lock } from "lucide-react";
import { Link as AriaLink } from "react-aria-components";

import { Badge } from "@/components/data/Badge";
import { GoalBar } from "@/components/data/GoalBar";
import { GoalMark } from "@/components/data/GoalMark";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TextLink } from "@/components/navigation/TextLink";
import { cn } from "@/lib/cn";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { goalRows } from "../lib/goals";
import { WIDGET_TEXT } from "../lib/messages";
import { GOAL_HEAD, GOAL_LINES, GOAL_LIST, GOAL_ROW } from "./goalsLayout";
import { WidgetFrame } from "./WidgetFrame";

export type GoalsWidgetProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * Goals (BR-F08-13, D-712): the first 4 active Goals in the Goals page's order, each with its
 * icon, name, percent and bar, its amounts, what it needs each month, and a lock badge when it is
 * locked, opening the Goal on the Goals page. Progress is all-time, whatever the month. "View all"
 * opens the Goals page. Without an active Goal it says so. A row's link is named by what it shows,
 * with commas only a screen reader gets, so its name always holds the words on screen.
 */
export function GoalsWidget({ data, locale }: Readonly<GoalsWidgetProps>) {
	const rows = goalRows(data.goals, locale);
	return (
		<WidgetFrame
			title={widgetTitle("goals")}
			action={
				<TextLink
					href="/goals"
					className="hover:text-accent-hover hover:decoration-1"
				>
					{WIDGET_TEXT.viewAll}
				</TextLink>
			}
		>
			{rows.length === 0 ?
				<EmptyState
					compact
					title={WIDGET_TEXT.noGoals}
				/>
			:	<ul className={GOAL_LIST}>
					{rows.map((row) => (
						<li key={row.id}>
							<AriaLink
								href={row.href}
								className={cn(
									GOAL_ROW,
									"rounded-control focus-visible:focus-ring hover:bg-soft text-ink cursor-pointer font-normal no-underline outline-none hover:no-underline",
								)}
							>
								<GoalMark
									icon={row.icon}
									color={row.color}
									size="sm"
								/>
								<span className={GOAL_LINES}>
									<span className={GOAL_HEAD}>
										<span className="text-body min-w-0 truncate font-semibold">
											{row.name}
										</span>
										<span className="sr-only">,</span>{" "}
										{row.locked && (
											<>
												<Badge
													tone="outline"
													icon={Lock}
												>
													{WIDGET_TEXT.locked}
												</Badge>
												<span className="sr-only">
													,
												</span>{" "}
											</>
										)}
										<span className="flex-1" />
										<span className="text-body figures font-semibold">
											{row.percent}
										</span>
										<span className="sr-only">,</span>{" "}
									</span>
									<GoalBar
										percentTenths={row.percentTenths}
										color={row.color}
									/>
									<span className="text-caption text-ink-2 figures flex flex-wrap justify-between gap-x-3">
										<span>{row.figures}</span>
										{row.need !== null && (
											<>
												<span className="sr-only">,</span>{" "}
												<span>{row.need}</span>
											</>
										)}
									</span>
								</span>
							</AriaLink>
						</li>
					))}
				</ul>
			}
		</WidgetFrame>
	);
}
