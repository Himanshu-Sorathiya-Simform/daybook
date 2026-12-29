import { apiFetch } from "@/lib/api/client";
import type { GoalWritten } from "@/lib/goals/answers";
import type { GoalEditInput } from "@/lib/goals/schemas";
import { goalPath } from "../lib/paths";
import { useGoalMutation } from "./useGoalMutation";

/** Changes a Goal's name, target, date, icon or color at its version (F06 section 11). */
export function useEditGoal() {
	return useGoalMutation(
		"edit",
		({
			id,
			version,
			body,
			idempotencyKey,
		}: {
			id: string;
			/** The version the change was made against, sent as `If-Match`. */
			version: number;
			body: GoalEditInput;
			idempotencyKey: string;
		}) =>
			apiFetch<GoalWritten>(goalPath(id), {
				method: "PATCH",
				body,
				version,
				idempotencyKey,
			}),
		() => ({ goals: "same", rows: "none" }),
	);
}
