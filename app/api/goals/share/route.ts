import { reply, route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { shareOut } from "@/server/dal/goals/move";

/** Adds money to 1 to 50 Goals in one save (F06 section 11, BR-F06-26): 201 with the Goals, the
 * Transactions written and the currency, or 200 with the same when an earlier request wrote
 * these ids (API-5). One Goal that takes none refuses them all. The body is checked in
 * `shareOut`. */
export const POST = route({}, async (ctx, tx, { body }) => {
	const { moved, created } = await shareOut(tx, requireProfile(ctx), body);
	return reply(moved, { status: created ? 201 : 200 });
});
