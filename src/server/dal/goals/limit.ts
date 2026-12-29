import "server-only";
import { sql } from "drizzle-orm";
import { goalLimitMessage } from "@/lib/goals/messages";
import { ApiError } from "../../api/errors";
import { safeInt } from "../../db/safe-int";
import type { RequestContext } from "../context";
import type { Tx } from "../with-user";

const CODE = "goals.active.max";

/** How many Goals may be active, or `null` for any number (P4): 3 on Free. */
export function goalLimit(ctx: Pick<RequestContext, "capabilities">): number | null {
	return ctx.capabilities[CODE].limit ?? null;
}

/** Takes the user's lock for the number of active Goals, until the transaction ends (BR-P4-08,
 * D-198). Every write that makes a Goal active takes it, after the profile lock and before any
 * Goal's (SRV-7), so two at once are counted one after the other. */
export async function lockGoalLimit(
	tx: Tx,
	ctx: Pick<RequestContext, "user">,
): Promise<void> {
	const lockKey = `${ctx.user.id}:${CODE}`;
	await tx.execute(
		sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
	);
}

/** 403 `premium_required` unless one more Goal may be active (BR-F06-02, D-99). The caller holds
 * `lockGoalLimit`. After a lapse of Premium the count can be above the limit. */
export async function requireFreeSlot(
	tx: Tx,
	ctx: Pick<RequestContext, "capabilities">,
): Promise<void> {
	const limit = goalLimit(ctx);
	if (limit === null) return;
	const { rows } = await tx.execute<{ count: string }>(
		sql`SELECT count(*)::text AS count FROM app.goals WHERE state = 'active'`,
	);
	const current = safeInt((rows[0] as { count: string }).count);
	if (current < limit) return;
	throw new ApiError("premium_required", {
		message: goalLimitMessage(limit),
		details: { capability: CODE, limit, current },
	});
}
