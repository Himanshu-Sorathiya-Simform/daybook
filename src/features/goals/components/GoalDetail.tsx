"use client";

import { Lock, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/actions/Button";
import { IconButton } from "@/components/actions/IconButton";
import { Badge } from "@/components/data/Badge";
import { GoalBar } from "@/components/data/GoalBar";
import { GoalMark } from "@/components/data/GoalMark";
import { Money } from "@/components/data/Money";
import { moneyOf, percentOf } from "@/lib/budgets/labels";
import type { GoalItem } from "@/lib/goals/answers";
import { goalAccepts } from "@/lib/goals/changes";
import type { GoalFormats } from "@/lib/goals/labels";
import { useGoalTransactions } from "../hooks/useGoalTransactions";
import { LIST_TEXT, PANEL_TEXT, PLAN_ACTIONS } from "../lib/messages";
import { canAddMoney, canTakeOut } from "../lib/money";
import { goalPlan, keysHint } from "../lib/plan";
import { dayOf } from "../lib/rows";
import { goalStatus, STATUS_ACTION_LABELS } from "../lib/status";
import { MoneyInOut } from "./MoneyInOut";
import { PlanBox } from "./PlanBox";
import { ProgressChart } from "./ProgressChart";

/** What can be done to a Goal, each on the Goal it is given. */
export type GoalActions = {
	onAddMoney: (goal: GoalItem) => void;
	onTakeOut: (goal: GoalItem) => void;
	/** Opens Edit, on the date when `atDate`. */
	onEdit: (goal: GoalItem, atDate: boolean) => void;
	onComplete: (goal: GoalItem) => void;
	onArchive: (goal: GoalItem) => void;
	onReopen: (goal: GoalItem) => void;
	onDelete: (goal: GoalItem) => void;
	/** Opens the choice of editable Goals, from a locked one. */
	onChoose: (goal: GoalItem) => void;
};

export type GoalDetailProps = {
	goal: GoalItem;
	formats: GoalFormats;
	/** How many Goals may be active, or `null` on Premium. */
	limit: number | null;
	/** The Undo notice, when it is about this Goal (BR-F06-31). */
	notice?: ReactNode;
	actions: GoalActions;
	/** Reopen has been sent. */
	isReopening: boolean;
	onClose: () => void;
};

/** What stands beside the amount: "of ₹30,000.00 · 16.7%", or "in it now" once it ended. */
const beside = (goal: GoalItem, f: GoalFormats): string =>
	goal.state === "active" ?
		`of ${moneyOf(goal.targetMinor, f)} · ${percentOf(goal.percentTenths, f)}`
	:	PANEL_TEXT.inItNow;

/**
 * The selected Goal (BR-F06-23), from top to bottom: what it is, with Close details, which
 * stays in view while the rest scrolls; the amount in it with the bar; the Undo notice; that
 * it reached its target, with Mark as completed; Add money and Take money out, which on a phone stay at the bottom of
 * the sheet; its plan; its progress chart; its latest Transactions; and Edit and Archive, or Reopen,
 * then Delete. The chart says once, with
 * Retry, that they could not be read.
 */
export function GoalDetail({
	goal,
	formats,
	limit,
	notice,
	actions,
	isReopening,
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
	const planAction = plan?.action ?? null;
	const accepts = goalAccepts(goal);
	const canAdd = canAddMoney(goal);
	const canTake = canTakeOut(goal);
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
			{notice}
			{reached && (
				<PlanBox
					lead={reached.lead}
					rest={reached.rest}
					action={{
						label: STATUS_ACTION_LABELS.complete,
						onPress: () => actions.onComplete(goal),
					}}
				/>
			)}
			{(canAdd || canTake) && (
				<div className="max-md:bg-page max-md:border-line flex flex-wrap gap-2 max-md:sticky max-md:-bottom-5 max-md:z-10 max-md:order-last max-md:-mx-5.5 max-md:-mb-5 max-md:flex-nowrap max-md:border-t max-md:px-5.5 max-md:pt-3 max-md:pb-5">
					{canAdd && (
						<Button
							className="justify-center max-md:order-last max-md:min-h-12 max-md:flex-1"
							onPress={() => actions.onAddMoney(goal)}
						>
							{PANEL_TEXT.add}
						</Button>
					)}
					{canTake && (
						<Button
							variant={canAdd ? "secondary" : "primary"}
							className="justify-center max-md:min-h-12 max-md:flex-1"
							onPress={() => actions.onTakeOut(goal)}
						>
							{PANEL_TEXT.takeOut}
						</Button>
					)}
				</div>
			)}
			{plan && (
				<PlanBox
					lead={plan.lead}
					rest={plan.rest}
					action={
						planAction && {
							label: PLAN_ACTIONS[planAction],
							onPress: () => {
								if (planAction === "chooseGoals")
									actions.onChoose(goal);
								else actions.onEdit(goal, true);
							},
						}
					}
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
			<div className="flex flex-wrap gap-2">
				{accepts.edit && (
					<Button
						variant="secondary"
						onPress={() => actions.onEdit(goal, false)}
					>
						{PANEL_TEXT.edit}
					</Button>
				)}
				{accepts.archive && (
					<Button
						variant="secondary"
						onPress={() => actions.onArchive(goal)}
					>
						{PANEL_TEXT.archive}
					</Button>
				)}
				{accepts.reopen && (
					<Button
						variant="secondary"
						isPending={isReopening}
						onPress={() => actions.onReopen(goal)}
					>
						{PANEL_TEXT.reopen}
					</Button>
				)}
				<Button
					variant="danger"
					onPress={() => actions.onDelete(goal)}
				>
					{PANEL_TEXT.delete}
				</Button>
			</div>
			<span className="flex-1" />
			<p className="text-caption text-ink-3 max-md:hidden">{keysHint(goal)}</p>
		</div>
	);
}
