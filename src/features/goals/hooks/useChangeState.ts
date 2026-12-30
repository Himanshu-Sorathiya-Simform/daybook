import { apiFetch } from "@/lib/api/client";
import type { GoalItem, GoalWritten } from "@/lib/goals/answers";
import type { GoalStateInput } from "@/lib/goals/schemas";
import { goalPath } from "../lib/paths";
import type { GoalWrite } from "../lib/refresh";
import { readStateError } from "../lib/write-errors";
import { useGoalMutation } from "./useGoalMutation";

export type StateRequest = {
	/** The Goal as the user saw it: its version is sent as `If-Match`. */
	goal: GoalItem;
	body: GoalStateInput;
	/** One per press (D-507). */
	idempotencyKey: string;
	/** How many Goals may be active, and the profile's currency, for an answer made here. */
	limit: number | null;
	currency: GoalWritten["currency"];
};

/** The Transactions a state change writes (BR-F06-43). */
function rowsOf({ money }: GoalStateInput): GoalWrite["rows"] {
	if (money?.kind !== "take-out") return "none";
	return money.to.kind === "expense" ? "expense" : "goal";
}

/** Completes, archives or reopens a Goal (F06 section 11). One that is already as asked, with its
 * money untouched, counts as done (`readStateError`). */
export function useChangeState() {
	return useGoalMutation(
		"state",
		async ({
			goal,
			body,
			idempotencyKey,
			limit,
			currency,
		}: StateRequest): Promise<GoalWritten> => {
			try {
				return await apiFetch<GoalWritten>(goalPath(goal.id), {
					method: "PATCH",
					body,
					version: goal.version,
					idempotencyKey,
				});
			} catch (error) {
				const current = readStateError(error, { goal, body, limit });
				return { goal: current, transactions: [], currency };
			}
		},
		(_answer, { body }) => ({ goals: "state", rows: rowsOf(body) }),
	);
}
