import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { readDatesQuery } from "@/server/dal/investments/query";
import { investmentHoldings } from "@/server/dal/investments/read";

/** What is held at the end of a range, the largest value first, each with the shape of its price
 * over it (F07 section 11, BR-F07-13, BR-F07-28). */
export const GET = route({}, (ctx, tx, { query }) =>
	investmentHoldings(tx, requireProfile(ctx), readDatesQuery(query)),
);
