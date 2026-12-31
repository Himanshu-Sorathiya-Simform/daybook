"use client";

import { Lock } from "lucide-react";
import { GridListItem as AriaGridListItem } from "react-aria-components";

import { Button } from "@/components/actions/Button";
import { Badge } from "@/components/data/Badge";
import { GoalBar } from "@/components/data/GoalBar";
import { GoalMark } from "@/components/data/GoalMark";
import { moneyOf } from "@/lib/budgets/labels";
import type { GoalItem } from "@/lib/goals/answers";
import { type GoalFormats, requiredLine } from "@/lib/goals/labels";
import { LIST_TEXT } from "../lib/messages";
import { endedAmount, endedLine, progressLine } from "../lib/rows";
import { goalStatus, type StatusAction, STATUS_ACTION_LABELS } from "../lib/status";

export type GoalRowProps = {
	goal: GoalItem;
	formats: GoalFormats;
	/** The button beside the status: Mark as completed, or Choose a new date. */
	onStatusAction: (action: StatusAction) => void;
};

/** An active Goal's bar, percent and date, monthly need and status. */
function ActiveFigures({ goal, formats, onStatusAction }: Readonly<GoalRowProps>) {
	const need = requiredLine(goal, formats);
	const status = goalStatus(goal, formats);
	const action = status?.action ?? null;
	return (
		<>
			<GoalBar
				percentTenths={goal.percentTenths}
				color={goal.color}
			/>
			<span className="text-caption text-ink-2 flex flex-wrap justify-between gap-x-3 gap-y-0.5">
				<span>{progressLine(goal, formats)}</span>
				{need !== null && <span>{need}</span>}
			</span>
			{status !== null && (
				<span className="text-caption text-ink-2 flex flex-wrap items-center gap-x-3 gap-y-1">
					<span>
						{status.lead !== "" && (
							<strong className="text-ink font-semibold">
								{status.lead}
							</strong>
						)}{" "}
						{status.rest}
					</span>
					{action !== null && (
						<Button
							variant="secondary"
							size="sm"
							onPress={() => onStatusAction(action)}
						>
							{STATUS_ACTION_LABELS[action]}
						</Button>
					)}
				</span>
			)}
		</>
	);
}

/** The whole row in one reading, the name first: a grid list names its rows by it. */
function rowText(goal: GoalItem, f: GoalFormats): string {
	if (goal.state !== "active")
		return [goal.name, endedAmount(goal, f), endedLine(goal, f)].join(", ");
	const status = goalStatus(goal, f);
	return [
		goal.name,
		`${moneyOf(goal.progressMinor, f)} of ${moneyOf(goal.targetMinor, f)}`,
		progressLine(goal, f),
		requiredLine(goal, f),
		status && `${status.lead} ${status.rest}`.trim(),
	]
		.filter(Boolean)
		.join(", ");
}

/**
 * One Goal in the list (BR-F06-22): its icon, name and badges and its amounts, then the bar,
 * the percent with the date, the monthly need and the status for an active Goal, or when it
 * ended and what is still in it. The status is always text, never a color alone, and
 * what it offers is a button of its own. Pressing the row selects the Goal.
 */
export function GoalRow({ goal, formats, onStatusAction }: Readonly<GoalRowProps>) {
	const isActive = goal.state === "active";
	return (
		<AriaGridListItem
			id={goal.id}
			textValue={rowText(goal, formats)}
			className="rounded-control focus-visible:focus-ring hover:bg-soft selected:bg-accent-soft -mx-3 flex cursor-pointer gap-3.5 px-3 py-3.5 transition-colors duration-(--dur-fast) ease-out outline-none"
		>
			<GoalMark
				icon={goal.icon}
				color={goal.color}
			/>
			<span className="figures flex min-w-0 flex-1 flex-col gap-1.75">
				<span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
					<span className="text-body flex min-w-0 flex-1 basis-40 flex-wrap items-baseline gap-x-2 gap-y-0.5">
						<span className="text-ink min-w-0 font-semibold wrap-anywhere">
							{goal.name}
						</span>
						{goal.locked && (
							<Badge
								tone="outline"
								icon={Lock}
							>
								{LIST_TEXT.locked}
							</Badge>
						)}
					</span>
					{isActive ?
						<span className="text-body text-ink-2">
							<span className="text-ink font-semibold">
								{moneyOf(goal.progressMinor, formats)}
							</span>{" "}
							of {moneyOf(goal.targetMinor, formats)}
						</span>
					:	<span className="text-caption text-ink-2">
							{endedAmount(goal, formats)}
						</span>
					}
				</span>
				{isActive ?
					<ActiveFigures
						goal={goal}
						formats={formats}
						onStatusAction={onStatusAction}
					/>
				:	<span className="text-caption text-ink-2">
						{endedLine(goal, formats)}
					</span>
				}
			</span>
		</AriaGridListItem>
	);
}
