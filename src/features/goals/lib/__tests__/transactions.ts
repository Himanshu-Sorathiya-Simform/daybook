import type { ListAnswer } from "@/lib/transactions/answers";
import type { Transaction } from "@/lib/transactions/model";

/** A Goal's Transaction number `n`: an amount above zero went in, one below came out. */
export function moved(
	n: number,
	occurredOn: string,
	minor: number,
	goalId = "goal",
): Transaction {
	const at = `${occurredOn}T06:00:00.000Z`;
	return {
		id: `0192f0c4-7a1e-7c3b-9d2a-${String(n).padStart(12, "0")}`,
		type: minor < 0 ? "goal_withdrawal" : "goal_contribution",
		amountMinor: Math.abs(minor),
		occurredAt: at,
		occurredOn,
		category: null,
		goalId,
		goal: { id: goalId, name: "Vacation", icon: "plane", color: "teal" },
		payee: null,
		description: null,
		note: null,
		source: "manual",
		demo: false,
		subscriptionId: null,
		subscription: null,
		dueOn: null,
		edited: false,
		version: 1,
		createdAt: at,
		updatedAt: at,
	};
}

/** One page of F03's list. */
export const pageOf = (
	items: Transaction[],
	nextCursor: string | null = null,
): ListAnswer => ({ items, nextCursor, currency: "INR" }) as ListAnswer;
