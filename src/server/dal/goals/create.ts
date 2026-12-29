import "server-only";
import { sql } from "drizzle-orm";
import type { GoalWritten } from "@/lib/goals/answers";
import { goalCreateSchema, goalWindowIssues } from "@/lib/goals/schemas";
import { ApiError, fromZodError, refuseIssues } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency } from "../currency";
import { requireEntryDates } from "../transactions/dates";
import { getTransaction } from "../transactions/get";
import type { NewTransaction } from "../transactions/insert";
import type { Tx } from "../with-user";
import { lockGoalLimit, requireFreeSlot } from "./limit";
import { insertAll } from "./money";
import { getGoalItem } from "./read";

/**
 * Creates a Goal with the client's id, and its opening amount when one is sent (BR-F06-01,
 * BR-F06-02, BR-F06-41), in this order:
 * 1. The body (`goalCreateSchema`): 422 with field paths.
 * 2. The profile lock (D-213), then the id: one the user already has answers that Goal unchanged,
 *    whatever the body now says, and writes no opening amount (API-5, D-493).
 * 3. The currency: 422 `currency_mismatch`.
 * 4. The windows of the id, `createdAt` and the target date, then the opening amount's dates,
 *    with the Goal's `createdAt` as its recording time.
 * 5. The limit lock, then the id once more, since a copy of this create may have committed while
 *    it waited (D-495); then the free slot: 403 `premium_required`.
 * 6. The Goal, then its opening amount. An id someone else has, or an opening id already in use,
 *    is 409 `id_conflict`, which rolls both back.
 */
export async function createGoal(
	tx: Tx,
	ctx: ProfiledContext,
	input: unknown,
): Promise<{ written: GoalWritten; created: boolean }> {
	const parsed = goalCreateSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	const { opening, ...body } = parsed.data;

	const currency = await lockCurrency(tx);
	/** The answer for a Goal that is already there, or `null`. The opening amount comes back with
	 * it when it is this Goal's, so the client can still undo the create. */
	const existing = async () => {
		const goal = await getGoalItem(tx, ctx, body.id);
		if (!goal) return null;
		const row = opening ? await getTransaction(tx, opening.id) : null;
		const transactions = row?.goalId === goal.id ? [row] : [];
		return { written: { goal, transactions, currency }, created: false };
	};
	const before = await existing();
	if (before) return before;

	if (body.currency !== currency) throw new ApiError("currency_mismatch");
	refuseIssues(goalWindowIssues(body, ctx));
	if (opening) {
		requireEntryDates(
			ctx,
			{ ...opening, createdAt: body.createdAt, ids: { id: opening.id } },
			"opening.",
		);
	}

	await lockGoalLimit(tx, ctx);
	const meanwhile = await existing();
	if (meanwhile) return meanwhile;
	await requireFreeSlot(tx, ctx);

	const { rows } = await tx.execute(
		sql`INSERT INTO app.goals (id, user_id, created_at, updated_at, name, target_minor,
			target_date, icon, color)
		VALUES (${body.id}, ${ctx.user.id}, ${body.createdAt}, ${ctx.now.toISOString()},
			${body.name}, ${body.targetMinor}, ${body.targetDate}, ${body.icon}, ${body.color})
		ON CONFLICT (id) DO NOTHING
		RETURNING id`,
	);
	// The user's own creates wait on the limit lock, so a taken id is someone else's.
	if (rows.length === 0) throw new ApiError("id_conflict");

	const first: NewTransaction[] =
		opening ?
			[
				{
					...opening,
					type: "goal_contribution",
					createdAt: body.createdAt,
					goalId: body.id,
					category: null,
					payee: null,
					description: null,
					note: null,
				},
			]
		:	[];
	const transactions = first.length > 0 ? await insertAll(tx, ctx, first) : [];
	const goal = await getGoalItem(tx, ctx, body.id);
	// The row was just inserted.
	if (!goal) throw new ApiError("internal");
	return { written: { goal, transactions, currency }, created: true };
}
