import { ApiError } from "@/server/api/errors";
import { reply, route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { takeOut } from "@/server/dal/goals/move";

/** Takes money out of a Goal, to unallocated, an expense or another Goal (F06 section 11,
 * BR-F06-25): 201 with the Goals it touched, the Transactions written and the currency, or 200
 * with the same when an earlier request wrote these ids (API-5). It takes no `If-Match`: money
 * changes no Goal's version. The body is checked in `takeOut`. */
export const POST = route({}, async (ctx, tx, { body, params }) => {
	const id = params["id"];
	if (typeof id !== "string") throw new ApiError("not_found");
	const { moved, created } = await takeOut(tx, requireProfile(ctx), id, body);
	return reply(moved, { status: created ? 201 : 200 });
});
