import "server-only";
import { sql } from "drizzle-orm";
import type { GoalDeleted } from "@/lib/goals/answers";
import { hasTransactionsMessage } from "@/lib/goals/messages";
import { goalDeleteSchema } from "@/lib/goals/schemas";
import { isUuid } from "@/lib/ids";
import { ApiError, fromZodError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency } from "../currency";
import type { Tx } from "../with-user";
import { goalNotFound, lockGoalItem, requireVersion } from "./lock";

/**
 * Deletes a Goal at `If-Match` `version`, whatever its state or lock (BR-F06-19, BR-F06-20,
 * D-692), in this order:
 * 1. An id that is not a UUID is 404; the body (`goalDeleteSchema`) is 422.
 * 2. The profile lock (D-213), then the Goal's: 404 without it, 409 `version_conflict` at another
 *    version. Every write of its Transactions takes the Goal's lock, so their number is final.
 * 3. A Goal with Transactions needs `withTransactions`, and `count` must be how many it has now:
 *    409 `has_dependents` with the real number, and nothing is deleted.
 * 4. Its Transactions, demo ones included, then the Goal.
 */
export async function deleteGoal(
	tx: Tx,
	ctx: ProfiledContext,
	id: string,
	version: number,
	input: unknown,
): Promise<GoalDeleted> {
	if (!isUuid(id)) throw goalNotFound();
	const parsed = goalDeleteSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);

	const currency = await lockCurrency(tx);
	const { goal } = await lockGoalItem(tx, ctx, id.toLowerCase());
	requireVersion(goal, version, currency);
	const count = goal.transactionCount;
	if ((parsed.data.count ?? 0) !== count) {
		throw new ApiError("has_dependents", {
			message: hasTransactionsMessage(goal.name, count),
			details: { count },
		});
	}

	if (count > 0) {
		await tx.execute(
			sql`DELETE FROM app.transactions WHERE goal_id = ${goal.id}::uuid`,
		);
	}
	await tx.execute(sql`DELETE FROM app.goals WHERE id = ${goal.id}::uuid`);
	return { deletedTransactions: count };
}
