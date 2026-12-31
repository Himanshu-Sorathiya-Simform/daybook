import { parseAmount } from "@/lib/amount";
import { moneyOf, percentOf } from "@/lib/budgets/labels";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { goalAccepts, writeRefusal } from "@/lib/goals/changes";
import { type GoalFormats, overSavingText, requiredLine } from "@/lib/goals/labels";
import type { Transaction, TxnType } from "@/lib/transactions/model";
import type { EntryLocale, EntryValues } from "./entry";

/**
 * Why a Transaction's Goal does not let it be changed (BR-F03-50, D-696), in the words the server
 * refuses with: "Vacation is completed, so its Transactions can't be changed.", or that the Goal
 * is locked. `null` when it can be changed, on a row with no Goal, and while the Goals are not
 * known or do not hold this one, when the server decides.
 */
export function readOnlyReason(
	row: Pick<Transaction, "goalId">,
	goals: GoalList | undefined,
): string | null {
	const goal = goals?.items.find((each) => each.id === row.goalId);
	return goal ? writeRefusal(goal, "rowChange", goals!.summary.limit) : null;
}

/**
 * The Goals the picker offers for a type (BR-F03-51), in the list's own order (BR-F06-35).
 * - **To Goal:** the active, unlocked ones.
 * - **From Goal:** those with money in them that a withdrawal can come from: the same, then
 *   completed and archived ones.
 * - **On an edit:** only Goals the Transaction can move to, which an ended one is not (BR-F03-13)
 *   and, for demo data, one of the user's own is not (D-237); its own Goal always (D-714).
 */
export function offeredGoals(
	type: TxnType,
	{ items }: Pick<GoalList, "items">,
	editing: Pick<Transaction, "goalId" | "demo"> | null,
): GoalItem[] {
	const isTaking = type === "goal_withdrawal";
	return items.filter((goal) => {
		if (goal.id === editing?.goalId) return true;
		if (isTaking && goal.progressMinor <= 0) return false;
		const accepts = goalAccepts(goal);
		if (editing) return accepts.rowChange && (goal.demo || !editing.demo);
		return isTaking ? accepts.withdrawal : accepts.contribution;
	});
}

/** A Goal as the picker shows it. */
export type GoalChoice = Pick<GoalItem, "id" | "icon" | "color"> & {
	/** "Vacation · 16.7%". */
	title: string;
	/** "₹6,250.00 a month to make March", "₹90,000.00 to go" or "Target reached"; for From Goal,
	 * "₹5,000.00 in it". */
	detail: string;
};

/** What the picker says of a Goal, for To Goal or From Goal (BR-F03-51). */
export function goalChoice(
	goal: GoalItem,
	type: TxnType,
	f: GoalFormats,
): GoalChoice {
	const { id, icon, color, name, percentTenths, progressMinor } = goal;
	const toGo =
		goal.remainingMinor > 0 ?
			`${moneyOf(goal.remainingMinor, f)} to go`
		:	"Target reached";
	return {
		id,
		icon,
		color,
		title: `${name} · ${percentOf(percentTenths, f)}`,
		detail:
			type === "goal_withdrawal" ?
				`${moneyOf(progressMinor, f)} in it`
			:	(requiredLine(goal, f) ?? toGo),
	};
}

type Moved = Pick<Transaction, "type" | "amountMinor">;

const intoGoals = ({ type, amountMinor }: Moved): number =>
	type === "goal_contribution" ? amountMinor : -amountMinor;

/** What a contribution adds to Goals, for the over-saving warning (BR-F03-15). On an edit only
 * the difference from the saved row counts, since that row is already in the unallocated figure
 * (D-702): a withdrawal turned into a contribution adds both amounts. Anything else adds 0. */
export function addedToGoals(entry: Moved, editing: Moved | null): number {
	if (entry.type !== "goal_contribution") return 0;
	return entry.amountMinor - (editing ? intoGoals(editing) : 0);
}

/** The over-saving warning for the entry as typed (BR-F03-15), or `null` when there is nothing to
 * warn of, and while the Goals are not known or the amount does not read as one. */
export function entryOverSaving(
	{ type, amount }: Pick<EntryValues, "type" | "amount">,
	editing: Moved | null,
	goals: Pick<GoalList, "summary"> | undefined,
	locale: EntryLocale,
): string | null {
	const parsed = parseAmount(amount, locale);
	if (!goals || !parsed.ok) return null;
	return overSavingText(
		addedToGoals({ type, amountMinor: parsed.minor }, editing),
		goals.summary.unallocatedAllTimeMinor,
		locale,
	);
}
