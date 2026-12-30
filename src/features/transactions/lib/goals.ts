import type { GoalList } from "@/lib/goals/answers";
import { writeRefusal } from "@/lib/goals/changes";
import type { Transaction } from "@/lib/transactions/model";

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
