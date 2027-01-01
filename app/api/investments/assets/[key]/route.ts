import { ApiError } from "@/server/api/errors";
import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { readDatesQuery } from "@/server/dal/investments/query";
import { investmentAsset } from "@/server/dal/investments/read";

/** One asset of the portfolio over a range (F07 section 11, BR-F07-27): its holding, its price on
 * every day since the user's first trade in it, and its trades. An asset the user has never
 * traded, known or not, gets 404. */
export const GET = route({}, (ctx, tx, { query, params }) => {
	const key = params["key"];
	const dates = readDatesQuery(query);
	if (typeof key !== "string") throw new ApiError("not_found");
	return investmentAsset(tx, requireProfile(ctx), dates, key);
});
