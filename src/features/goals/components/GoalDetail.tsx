"use client";

import { Lock, X } from "lucide-react";

import { IconButton } from "@/components/actions/IconButton";
import { Badge } from "@/components/data/Badge";
import { GoalBar } from "@/components/data/GoalBar";
import { GoalMark } from "@/components/data/GoalMark";
import { Money } from "@/components/data/Money";
import { moneyOf, percentOf } from "@/lib/budgets/labels";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { useGoalTransactions } from "../hooks/useGoalTransactions";
import { LIST_TEXT, PANEL_TEXT } from "../lib/messages";
import { goalPlan } from "../lib/plan";
import { dayOf } from "../lib/rows";
import { goalStatus } from "../lib/status";
import { MoneyInOut } from "./MoneyInOut";
import { PlanBox } from "./PlanBox";
import { ProgressChart } from "./ProgressChart";

export type GoalDetailProps = {
	goal: GoalItem;
	formats: GoalFormats;
	/** How many Goals may be active, or `null` on Premium. */
	limit: number | null;
	onClose: () => void;
};

/** What stands beside the amount: "of ₹30,000.00 · 16.7%", or "in it now" once it ended. */
const beside = (goal: GoalItem, f: GoalFormats): string =>
	goal.state === "active" ?
		`of ${moneyOf(goal.targetMinor, f)} · ${percentOf(goal.percentTenths, f)}`
	:	PANEL_TEXT.inItNow;

/**
 * The selected Goal (BR-F06-23), from top to bottom: what it is, with Close details, which
 * stays in view while the rest scrolls; the amount in it with the bar; that it reached its
 * target; its plan; its progress chart; and its latest Transactions. The chart says once, with
 * Retry, that they could not be read.
 */
export function GoalDetail({
	goal,
	formats,
	limit,
	onClose,
}: Readonly<GoalDetailProps>) {
	const transactions = useGoalTransactions(goal.id);
	const failed =
		!transactions.data
		&& (transactions.isError || transactions.fetchStatus === "paused");
	const reached =
		goal.paceStatus === "reached" && !goal.locked ?
			goalStatus(goal, formats)
		:	null;
	const plan = goalPlan(goal, formats, limit);
	return (
		<div className="flex min-h-full flex-col gap-4">
			<div className="bg-section sticky -top-5 z-10 -mt-5 flex items-center pt-5">
				<h2 className="text-label text-ink-2 flex-1">
					{PANEL_TEXT.kinds[goal.state]}
				</h2>
				<IconButton
					icon={X}
					label={PANEL_TEXT.close}
					variant="plain"
					size="sm"
					onPress={onClose}
				/>
			</div>
			<div className="flex items-center gap-3">
				<GoalMark
					icon={goal.icon}
					color={goal.color}
					size="lg"
				/>
				<div className="flex min-w-0 flex-col gap-0.5">
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<h3 className="text-heading text-ink min-w-0 wrap-anywhere">
							{goal.name}
						</h3>
						{goal.locked && (
							<Badge
								tone="outline"
								icon={Lock}
							>
								{LIST_TEXT.locked}
							</Badge>
						)}
					</div>
					<p className="text-caption text-ink-3 figures">
						{`Started ${dayOf(goal.createdAt, formats)}`}
					</p>
				</div>
			</div>
			<div className="flex flex-col gap-2">
				<p className="flex flex-wrap items-baseline gap-x-2">
					<Money
						minor={goal.progressMinor}
						currency={formats.currency}
						numberLocale={formats.numberLocale}
						variant="readout"
						tone="neutral"
					/>{" "}
					<span className="text-body-lg text-ink-2 figures font-medium">
						{beside(goal, formats)}
					</span>
				</p>
				{goal.state === "active" && (
					<GoalBar
						percentTenths={goal.percentTenths}
						color={goal.color}
						className="h-2.5"
					/>
				)}
			</div>
			{reached && (
				<PlanBox
					lead={reached.lead}
					rest={reached.rest}
				/>
			)}
			{plan && (
				<PlanBox
					lead={plan.lead}
					rest={plan.rest}
				/>
			)}
			<ProgressChart
				goal={goal}
				rows={transactions.data}
				failed={failed}
				onRetry={() => void transactions.refetch()}
				formats={formats}
			/>
			{!failed && (
				<MoneyInOut
					goal={goal}
					rows={transactions.data}
					formats={formats}
				/>
			)}
			<span className="flex-1" />
			<p className="text-caption text-ink-3 max-md:hidden">
				{PANEL_TEXT.keysHint}
			</p>
		</div>
	);
}
