import { apiFetch } from "@/lib/api/client";
import { useGoalMutation } from "./useGoalMutation";

/** One request that only moves money: Add money, Take money out or Share out. */
export type MoneyRequest = {
	path: string;
	body: unknown;
	/** Whether it writes an expense too, which more of the app reads. */
	hasExpense: boolean;
};

/** Sends a request that moves money (F06 section 11). Money changes no Goal's version, so it
 * takes no `If-Match`. */
export function useMoveMoney<Answer>() {
	return useGoalMutation(
		"money",
		({
			path,
			body,
			idempotencyKey,
		}: MoneyRequest & {
			/** One per press (D-507). */
			idempotencyKey: string;
		}) => apiFetch<Answer>(path, { method: "POST", body, idempotencyKey }),
		(_answer, { hasExpense }) => ({
			goals: "same",
			rows: hasExpense ? "expense" : "goal",
		}),
	);
}
