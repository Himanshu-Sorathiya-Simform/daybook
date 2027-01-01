import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { readSeriesQuery } from "@/server/dal/investments/query";
import { investmentSeries } from "@/server/dal/investments/read";

/** Every day, month and trade of a range (F07 section 11, BR-F07-14, BR-F07-25). `compare` adds
 * what the same money would be worth in one asset (BR-F07-24). */
export const GET = route({}, (ctx, tx, { query }) => {
	const { dates, compare } = readSeriesQuery(query);
	return investmentSeries(tx, requireProfile(ctx), dates, compare);
});
