import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { chooseEditableGoals } from "@/server/dal/goals/editable";

/** Chooses which Goals stay editable after Premium ends (F06 section 11, BR-F06-13): 200 with the
 * list, as `GET /api/goals` answers it. The body is checked in `chooseEditableGoals`. */
export const PUT = route({}, (ctx, tx, { body }) =>
	chooseEditableGoals(tx, requireProfile(ctx), body),
);
