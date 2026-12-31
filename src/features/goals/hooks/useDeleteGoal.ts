import { apiFetch, ApiRequestError } from "@/lib/api/client";
import type { GoalDeleted, GoalItem } from "@/lib/goals/answers";
import { uuidV7 } from "@/lib/ids";
import { deleteBody } from "../lib/delete";
import { DELETE_TEXT } from "../lib/messages";
import { goalPath } from "../lib/paths";
import { useGoalMutation } from "./useGoalMutation";
import { type GoalWriteOptions, useGoalWrite } from "./useGoalWrite";

/**
 * Delete (BR-F06-19, BR-F06-20): the Goal at its version, with how many Transactions the dialog
 * named. A Goal that is already gone is as asked, so a 404 counts as done, also when an earlier
 * press got through without an answer. Another number, a 409, is the dialog's own line, and the
 * page reads the Goals again.
 */
export function useDeleteGoal({
	goal,
	onClose,
	onSaved,
}: Pick<GoalWriteOptions, "onClose" | "onSaved"> & { goal: GoalItem }) {
	const remove = useGoalMutation(
		"delete",
		async ({
			id,
			version,
			count,
		}: {
			id: string;
			version: number;
			count: number;
		}): Promise<GoalDeleted> => {
			try {
				return await apiFetch<GoalDeleted>(goalPath(id), {
					method: "DELETE",
					body: deleteBody(count),
					version,
					idempotencyKey: uuidV7(),
				});
			} catch (error) {
				if (error instanceof ApiRequestError && error.status === 404)
					return { deletedTransactions: count };
				throw error;
			}
		},
		({ deletedTransactions }) => ({
			goals: "count",
			rows: deletedTransactions > 0 ? "goal" : "none",
		}),
	);
	const { submit, ...write } = useGoalWrite({
		onClose,
		onSaved,
		onFields: (fields) => Object.values(fields)[0] ?? null,
		failedText: DELETE_TEXT.failed,
	});
	return {
		...write,
		confirm: () =>
			void submit({
				send: async (current) => ({
					kind: "delete",
					before: current ?? goal,
					...(await remove.mutateAsync({
						id: goal.id,
						version: (current ?? goal).version,
						count: goal.transactionCount,
					})),
				}),
				over: () => goal,
				isDelete: true,
			}),
		isPending: remove.isPending,
	};
}
