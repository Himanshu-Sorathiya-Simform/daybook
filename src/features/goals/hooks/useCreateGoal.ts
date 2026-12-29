import { apiFetch } from "@/lib/api/client";
import { GOALS_PATH } from "@/lib/api/goals";
import type { GoalWritten } from "@/lib/goals/answers";
import type { GoalCreateInput } from "@/lib/goals/schemas";
import { useGoalMutation } from "./useGoalMutation";

/** Creates a Goal, with its opening amount when it has one (F06 section 11). The body has the
 * client's ids, so sending it again after no answer never makes a second Goal. */
export function useCreateGoal() {
	return useGoalMutation(
		"create",
		({
			body,
			idempotencyKey,
		}: {
			body: GoalCreateInput;
			/** One per press (D-507). */
			idempotencyKey: string;
		}) =>
			apiFetch<GoalWritten>(GOALS_PATH, {
				method: "POST",
				body,
				idempotencyKey,
			}),
		({ transactions }) => ({
			goals: "count",
			rows: transactions.length > 0 ? "goal" : "none",
		}),
	);
}
