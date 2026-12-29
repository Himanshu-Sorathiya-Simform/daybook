import { ApiError } from "@/server/api/errors";
import { route } from "@/server/api/route";
import { requireProfile } from "@/server/dal/context";
import { changeGoal } from "@/server/dal/goals/change";
import { deleteGoal } from "@/server/dal/goals/remove";

/** Changes a Goal at its `If-Match` version (F06 section 11): an edit, or Complete, Archive or
 * Reopen with what happens to its money (BR-F06-03, BR-F06-10, BR-F06-43). 200 with the Goal,
 * the Transactions written and the currency. A stale version gets 409 with the current Goal; a
 * missing one, another user's, or an id that is not a UUID gets 404. The body is checked in
 * `changeGoal`. */
export const PATCH = route(
	{ versioned: true },
	(ctx, tx, { body, params, version }) => {
		const id = params["id"];
		// The wrapper refuses a versioned route's request without `If-Match` (400).
		if (typeof id !== "string" || version === null)
			throw new ApiError("not_found");
		return changeGoal(tx, requireProfile(ctx), id, version, body);
	},
);

/** Deletes a Goal at its `If-Match` version (F06 section 11, BR-F06-20): 200 with how many of its
 * Transactions went with it. One that has Transactions gets 409 with their number, unless the
 * body names that number. The body is checked in `deleteGoal`. */
export const DELETE = route(
	{ versioned: true },
	(ctx, tx, { body, params, version }) => {
		const id = params["id"];
		// The wrapper refuses a versioned route's request without `If-Match` (400).
		if (typeof id !== "string" || version === null)
			throw new ApiError("not_found");
		return deleteGoal(tx, requireProfile(ctx), id, version, body);
	},
);
