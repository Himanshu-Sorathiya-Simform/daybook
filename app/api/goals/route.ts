import { reply, route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { createGoal } from "@/server/dal/goals/create";
import { listGoals } from "@/server/dal/goals/read";

/** The Goals page's data (F06 section 11): every Goal with its figures and lock, in the page's
 * order, the summary, and the profile currency (BR-F06-35, BR-F06-36). */
export const GET = route({}, (ctx, tx) => listGoals(tx, requireProfile(ctx)));

/** Creates a Goal, with an opening amount when sent (F06 section 11, BR-F06-01, BR-F06-41): 201
 * with the Goal, the Transactions written and the currency, or 200 with the Goal an earlier
 * create of the same id made (API-5). The body is checked in `createGoal`. */
export const POST = route({}, async (ctx, tx, { body }) => {
	const { written, created } = await createGoal(tx, requireProfile(ctx), body);
	return reply(written, { status: created ? 201 : 200 });
});
