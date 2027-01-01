import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { readDatesQuery } from "@/server/dal/investments/query";
import { investmentTrades } from "@/server/dal/investments/read";

/** Every buy and sell up to the end of a range, by month, newest first (F07 section 11,
 * BR-F07-26). Of the dates only the end counts. */
export const GET = route({}, (ctx, tx, { query }) =>
	investmentTrades(tx, requireProfile(ctx), readDatesQuery(query)),
);
