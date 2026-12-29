import { useQuery } from "@tanstack/react-query";

import { goalListOptions } from "@/lib/api/goals";

/** Every Goal, in the page's order, with the summary (F06 section 11). */
export function useGoals() {
	return useQuery(goalListOptions());
}
