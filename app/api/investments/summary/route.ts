import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { readDatesQuery } from "@/server/dal/investments/query";
import { investmentSummary } from "@/server/dal/investments/read";

/** The portfolio's figures for a range (F07 section 11): its value, what was bought and sold, the
 * change, the return, the gains, the types and what moved it, with the profile currency. */
export const GET = route({}, (ctx, tx, { query }) =>
	investmentSummary(tx, requireProfile(ctx), readDatesQuery(query)),
);
