import { moneyOf } from "@/lib/budgets/labels";
import { monthOf, monthsFrom } from "@/lib/budgets/months";
import { formatMonth, formatShortDate } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import { averagedMonths, createdMonth } from "@/lib/goals/figures";
import { type GoalFormats, requiredLine } from "@/lib/goals/labels";
import { PROJECTION_MONTHS } from "@/lib/goals/model";
import { PLAN_ACTIONS } from "./messages";

/** What the button beside a status does. */
export type StatusAction = "complete" | "newDate";

export const STATUS_ACTION_LABELS = {
	complete: "Mark as completed",
	newDate: PLAN_ACTIONS.newDate,
} as const satisfies Record<StatusAction, string>;

/** How a Goal is doing, in words (BR-F06-34): `lead` is the emphasized start and `rest` what
 * follows it. Either can be empty, never both. */
export type GoalStatus = {
	lead: string;
	rest: string;
	action: StatusAction | null;
};

type Paced = Pick<GoalItem, "paceMinor" | "projectedMonth">;

/** "At your pace, about Sep 2027", or "At your pace, over 50 years" past the limit; `null`
 * without a pace above zero. */
function atYourPace({ paceMinor, projectedMonth }: Paced, f: GoalFormats) {
	if (projectedMonth !== null)
		return `At your pace, about ${formatMonth(projectedMonth, f, "short")}`;
	return paceMinor !== null && paceMinor > 0 ?
			`At your pace, over ${PROJECTION_MONTHS / 12} years`
		:	null;
}

/** "Nothing added in the last 3 full months.", naming the months the pace covers, or "More
 * taken out than added…" when the pace is negative. A page left open past the end of the month
 * can be a month behind the answer it shows, so it names one month at the least. */
export function nothingAddedText(
	{ paceMinor, createdAt }: Pick<GoalItem, "paceMinor" | "createdAt">,
	{ today, timezone }: Pick<GoalFormats, "today" | "timezone">,
): string {
	const what =
		paceMinor !== null && paceMinor < 0 ?
			"More taken out than added"
		:	"Nothing added";
	const months = averagedMonths(createdMonth(createdAt, timezone), monthOf(today));
	return months <= 1 ?
			`${what} in the last full month.`
		:	`${what} in the last ${months} full months.`;
}

/** ", 6 months late": how far the projected month is past the target's, or nothing. */
export function latenessText({
	projectedMonth,
	targetDate,
}: Pick<GoalItem, "projectedMonth" | "targetDate">): string {
	if (projectedMonth === null || targetDate === null) return "";
	const months = monthsFrom(monthOf(targetDate), projectedMonth);
	if (months <= 0) return "";
	return months === 1 ? ", 1 month late" : `, ${months} months late`;
}

/** "Over target by ₹3,600.00." (BR-F06-18), or nothing at the target exactly. */
export function overTargetText(
	{ progressMinor, targetMinor }: Pick<GoalItem, "progressMinor" | "targetMinor">,
	f: GoalFormats,
): string {
	return progressMinor > targetMinor ?
			`Over target by ${moneyOf(progressMinor - targetMinor, f)}.`
		:	"";
}

/** The status of an active Goal as the page writes it; `null` for a completed or archived one.
 * A lock comes before everything: nothing else can be acted on until it is gone. */
export function goalStatus(goal: GoalItem, f: GoalFormats): GoalStatus | null {
	const { paceStatus } = goal;
	if (paceStatus === null) return null;
	const says = (
		lead: string,
		rest: string,
		action: StatusAction | null = null,
	): GoalStatus => ({ lead, rest, action });
	if (goal.locked) return says("Locked.", "Its Transactions can't change.");
	const left = () => moneyOf(goal.remainingMinor, f);
	const pace = atYourPace(goal, f);
	switch (paceStatus) {
		case "reached":
			return says("Target reached.", overTargetText(goal, f), "complete");
		case "passed":
			return says("Target date passed.", `${left()} to go.`, "newDate");
		case "due":
			return says(
				"Due this month.",
				`${left()} by ${formatShortDate(goal.targetDate as string, f)}.`,
			);
		case "onTime":
			return says(
				"On time this month.",
				`Keep adding ${requiredLine(goal, f)}.`,
			);
		case "early":
			return says("", "Your pace shows after a full month.");
		case "onPace":
			return says("On pace.", `${pace}.`);
		case "behind":
			return says(
				"Behind.",
				pace === null ?
					nothingAddedText(goal, f)
				:	`${pace}${latenessText(goal)}.`,
			);
		case "noDate":
			return says("", `${pace}.`);
		case "idle":
			return says("", nothingAddedText(goal, f));
	}
}
