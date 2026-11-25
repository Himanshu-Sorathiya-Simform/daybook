import { QUERY_ROOTS } from "@/lib/api/query-keys";
import type { Month } from "@/lib/budgets/months";

const DASHBOARD = [QUERY_ROOTS.dashboard] as const;
const LAYOUT = [QUERY_ROOTS.layout] as const;

/**
 * The Dashboard's keys (STATE-5): the root, the kind of read, then its parameters. A day
 * popover's Transactions are an F03 read, but they move with the same writes as the figures
 * beside them, so they sit under this root too: a finance write invalidates the whole prefix,
 * every month and the open popover with it (D-295, F08 section 12). A `null` date is a read
 * still waiting for one, which never matches a real day's answer.
 */
export const dashboardKeys = {
	all: DASHBOARD,
	month: (month: Month) => [...DASHBOARD, "month", month] as const,
	day: (date: string | null) => [...DASHBOARD, "day", date] as const,
};

/** The saved views' keys. A view write sets this root from the answer and invalidates nothing
 * else, and no finance write touches it (F08 section 12). */
export const layoutKeys = {
	all: LAYOUT,
	views: () => [...LAYOUT, "views"] as const,
};
