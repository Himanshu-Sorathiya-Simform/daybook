import { useGoals } from "@/hooks/useGoals";
import type { TransactionFilter } from "@/lib/transactions/url";
import type { FilterNames } from "../lib/filter-labels";
import { useSubscriptionNames } from "./useSubscriptionNames";

/** The names of the Subscription and the Goal a filter holds, for their chips (D-541). Each list
 * is read only while its filter is on, and a name is `null` while its list loads, when it fails
 * and for an id the list does not hold. */
export function useFilterNames({
	sub,
	goal,
}: Pick<TransactionFilter, "sub" | "goal">): FilterNames {
	const subscriptions = useSubscriptionNames(sub !== undefined);
	const goals = useGoals({ enabled: goal !== undefined });
	return {
		subscription: subscriptions.data?.get(sub ?? "") ?? null,
		goal: goals.data?.items.find((each) => each.id === goal)?.name ?? null,
	};
}
