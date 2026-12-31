import { useQuery } from "@tanstack/react-query";

import { goalListOptions } from "@/lib/api/goals";

/** Every Goal, in the page's order, with the summary (F06 section 11). With `enabled` false
 * nothing is asked, though a list another page already holds is still answered from the shared
 * cache. */
export function useGoals({ enabled = true }: { enabled?: boolean } = {}) {
	return useQuery({ ...goalListOptions(), enabled });
}
