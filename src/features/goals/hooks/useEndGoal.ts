import { useRef } from "react";

import type { GoalItem, GoalList } from "@/lib/goals/answers";
import type { EndedState } from "@/lib/goals/model";
import type { GoalStateInput } from "@/lib/goals/schemas";
import { uuidV7 } from "@/lib/ids";
import { withChanges } from "../lib/conflict";
import { leavesPlace } from "../lib/limit";
import { useChangeState } from "./useChangeState";
import { type GoalWriteOptions, useGoalWrite } from "./useGoalWrite";

/** The ids of the Transactions one choice writes, and the moment of the press. */
export type EndingStamp = { withdrawalId: string; secondId: string; now: Date };

/**
 * Save in Complete and Archive (BR-F06-28, BR-F06-43). Each choice keeps its Transactions' ids
 * while the dialog is open, so pressing again after no answer finds what the first press wrote,
 * and another choice never meets them: the Goal has ended by then, and the server says so.
 */
export function useEndGoal({
	goal,
	to,
	list,
	...options
}: GoalWriteOptions & { goal: GoalItem; to: EndedState; list: GoalList }) {
	const ids = useRef(new Map<string, Omit<EndingStamp, "now">>());
	const change = useChangeState();
	const { submit, ...write } = useGoalWrite(options);

	return {
		...write,
		/** `choice` tells one choice from another; `make` builds the request, or `null` for nothing
		 * to send. */
		save: async (
			choice: string,
			make: (stamp: EndingStamp) => GoalStateInput | null,
		): Promise<void> => {
			const own = ids.current.get(choice) ?? {
				withdrawalId: uuidV7(),
				secondId: uuidV7(),
			};
			ids.current.set(choice, own);
			const body = make({ ...own, now: new Date() });
			if (body === null) return;
			await submit({
				send: async (current) => {
					const before = current ?? goal;
					const saved = await change.mutateAsync({
						goal: before,
						body,
						idempotencyKey: uuidV7(),
						limit: list.summary.limit,
						currency: list.currency,
					});
					return {
						kind: to === "completed" ? "complete" : "archive",
						before,
						saved,
						canUndo: leavesPlace(list, goal.id),
					};
				},
				over: (current) => withChanges(current, { state: to }),
			});
		},
		isPending: change.isPending,
	};
}
