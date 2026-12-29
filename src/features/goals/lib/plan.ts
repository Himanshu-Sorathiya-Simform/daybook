import { moneyOf } from "@/lib/budgets/labels";
import { monthOf, shiftMonth } from "@/lib/budgets/months";
import { formatMonth } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import { type GoalFormats, requiredLine, targetMonthName } from "@/lib/goals/labels";
import { dayOf } from "./rows";
import { goalStatus, nothingAddedText } from "./status";

/** The plan box of the panel: `lead` is the emphasized start, `rest` what follows. Either can
 * be empty, never both. */
export type GoalPlan = { lead: string; rest: string };

const addingText = (goal: GoalItem, f: GoalFormats): string =>
	goal.paceMinor !== null && goal.paceMinor > 0 ?
		`You're adding about ${moneyOf(goal.paceMinor, f)} a month.`
	:	nothingAddedText(goal, f);

/** "March needs ₹6,250.00 a month from December, or ₹5,000.00 if you also add in November.",
 * without the last part when this month needs nothing more. */
function needText(goal: GoalItem, f: GoalFormats): string {
	const month = monthOf(f.today);
	const by = targetMonthName(monthOf(goal.targetDate as string), f);
	const next = formatMonth(shiftMonth(month, 1), f, "name");
	const need = `${by} needs ${moneyOf(goal.requiredMonthlyMinor as number, f)} a month from ${next}`;
	const now = goal.startNowMinor ?? 0;
	return now > 0 ?
			`${need}, or ${moneyOf(now, f)} if you also add in ${formatMonth(month, f, "name")}.`
		:	`${need}.`;
}

/** What an ended Goal reached and still holds. */
function endedPlan(goal: GoalItem, f: GoalFormats): GoalPlan {
	const left = goal.progressMinor > 0 ? moneyOf(goal.progressMinor, f) : null;
	if (goal.state === "completed") {
		const on = goal.completedAt === null ? "" : ` ${dayOf(goal.completedAt, f)}`;
		const reached = moneyOf(goal.completedMinor ?? goal.targetMinor, f);
		return {
			lead: `Completed${on} with ${reached}.`,
			rest:
				left === null ?
					"Nothing is left in it."
				:	`${left} is still in it. Take it out when you spend it.`,
		};
	}
	const on = goal.archivedAt === null ? "" : ` ${dayOf(goal.archivedAt, f)}`;
	return {
		lead: `Archived${on}.`,
		rest:
			left === null ?
				"Nothing is left in it."
			:	`${left} is still set aside in it.`,
	};
}

/** A locked Goal (BR-F06-14), naming how many may stay editable. */
function lockedPlan({ name }: GoalItem, limit: number | null): GoalPlan {
	const choice =
		limit === null ? "one of your editable Goals"
		: limit === 1 ? "your editable Goal"
		: `one of your ${limit} editable Goals`;
	return {
		lead: `${name} is locked.`,
		rest: `Upgrade, or choose it as ${choice}. You can still archive it and get its money back.`,
	};
}

/** The panel's plan (BR-F06-23, step 6): what a Goal needs from here. `null` for one that
 * reached its target, which has its own line above. */
export function goalPlan(
	goal: GoalItem,
	f: GoalFormats,
	limit: number | null,
): GoalPlan | null {
	if (goal.state !== "active") return endedPlan(goal, f);
	if (goal.locked) return lockedPlan(goal, limit);
	switch (goal.paceStatus) {
		case "reached":
			return null;
		case "onTime":
			return {
				lead: "On time this month.",
				rest: `You've added ${moneyOf(goal.addedThisMonthMinor, f)}. Keep adding ${requiredLine(goal, f)}.`,
			};
		case "onPace":
		case "behind":
			return { lead: addingText(goal, f), rest: needText(goal, f) };
		case "early":
			if (goal.requiredStatus === "monthly")
				return { lead: "Too early for a pace.", rest: needText(goal, f) };
			break;
		case "noDate":
			return {
				lead: addingText(goal, f),
				rest: goalStatus(goal, f)?.rest ?? "",
			};
	}
	return goalStatus(goal, f);
}
