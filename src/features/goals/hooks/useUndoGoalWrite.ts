import { apiFetch } from "@/lib/api/client";
import type { GoalUndone } from "@/lib/goals/answers";
import type { UndoPlan } from "../lib/notices";
import { UNDO_PATH } from "../lib/paths";
import { useGoalMutation } from "./useGoalMutation";

/** Undoes a Goal write in one request (BR-F06-32). The versions are in the body. */
export function useUndoGoalWrite() {
	return useGoalMutation(
		"undo",
		({ plan, idempotencyKey }: { plan: UndoPlan; idempotencyKey: string }) =>
			apiFetch<GoalUndone>(UNDO_PATH, {
				method: "POST",
				body: plan.body,
				idempotencyKey,
			}),
		(_answer, { plan }) => plan.changes,
	);
}
