import { useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { goalKeys } from "@/lib/api/goals";
import type { GoalList } from "@/lib/goals/answers";
import type { GoalEditableInput } from "@/lib/goals/schemas";
import { uuidV7 } from "@/lib/ids";
import { CHOOSE_TEXT } from "../lib/messages";
import { EDITABLE_PATH } from "../lib/paths";
import { useGoalMutation } from "./useGoalMutation";
import { useGoalWrite } from "./useGoalWrite";

/**
 * Save choice (BR-F06-13): which Goals stay editable. The answer is the whole list, so the page
 * shows the new locks also when reading it again fails. It has no notice and no Undo, since
 * Change is always there (D-711). A refusal is the dialog's own line, and the page reads the
 * Goals again.
 */
export function useChooseGoals({ onClose }: { onClose: () => void }) {
	const queryClient = useQueryClient();
	const choose = useGoalMutation(
		"choose",
		async (body: GoalEditableInput) => {
			const list = await apiFetch<GoalList>(EDITABLE_PATH, {
				method: "PUT",
				body,
				idempotencyKey: uuidV7(),
			});
			queryClient.setQueryData(goalKeys.list(), list);
			return list;
		},
		() => ({ goals: "state", rows: "none" }),
	);
	const { submit, failure, clearFailure } = useGoalWrite<GoalList>({
		onClose,
		onSaved: () => {},
		onFields: (fields) => Object.values(fields)[0] ?? null,
		failedText: CHOOSE_TEXT.failed,
	});
	return {
		save: (goalIds: string[]) =>
			submit({
				send: () => choose.mutateAsync({ goalIds }),
				// A choice changes no Goal's version, so it is never behind one.
				over: (current) => current,
			}),
		failure,
		clearFailure,
		isPending: choose.isPending,
	};
}
