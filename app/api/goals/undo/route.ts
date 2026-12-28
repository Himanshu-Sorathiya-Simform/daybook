import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { undoGoalWrite } from "@/server/dal/goals/undo";

/** Undoes one Goal write (F06 section 11, BR-F06-32): 200 with the Goals as they now are, how
 * many Transactions it deleted, and the currency. The versions it needs are in the body, since
 * it names several rows, so it takes no `If-Match`. The body is checked in `undoGoalWrite`. */
export const POST = route({}, (ctx, tx, { body }) =>
	undoGoalWrite(tx, requireProfile(ctx), body),
);
