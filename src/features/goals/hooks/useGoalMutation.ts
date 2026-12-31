import { useMutation, useQueryClient } from "@tanstack/react-query";

import { QUERY_ROOTS } from "@/lib/api/query-keys";
import { type GoalWrite, refreshAfterGoalWrite } from "../lib/refresh";

/**
 * A write to the user's Goals. Before M5 nothing queues: offline it fails at once rather than
 * waiting for the connection (D-241). Once confirmed it refreshes what `changes` says it changed
 * and settles when those reads have, so its notice never sits beside older figures. A refusal is
 * the error.
 */
export function useGoalMutation<Variables, Answer>(
	name: string,
	send: (variables: Variables) => Promise<Answer>,
	changes: (answer: Answer, variables: Variables) => GoalWrite,
) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationKey: [QUERY_ROOTS.goals, name],
		networkMode: "always",
		mutationFn: send,
		onSuccess: (answer, variables) =>
			refreshAfterGoalWrite(queryClient, changes(answer, variables)),
	});
}
