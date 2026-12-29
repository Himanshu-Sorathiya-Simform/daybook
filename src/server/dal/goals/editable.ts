import "server-only";
import { sql } from "drizzle-orm";
import type { CurrencyCode } from "@/lib/currency";
import type { GoalList } from "@/lib/goals/answers";
import { choiceIssue } from "@/lib/goals/locks";
import type { GoalState } from "@/lib/goals/model";
import { goalEditableSchema } from "@/lib/goals/schemas";
import { ApiError, fromZodError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import type { Tx } from "../with-user";
import { goalLimit, lockGoalLimit } from "./limit";
import { listGoals } from "./read";

/**
 * `PUT /api/goals/editable` (BR-F06-13): which Goals stay editable after a lapse. The locks come
 * in SRV-7's order: the profile, through the write of `goals_chosen_at` itself, so it is never
 * upgraded; the limit lock; then every Goal by id. A choice the rules refuse is 422 on `goalIds`
 * and rolls the time back with it. No Goal's `version` or `updated_at` moves, so a queued edit
 * never conflicts with a choice. Answers the list, as `GET /api/goals` does.
 */
export async function chooseEditableGoals(
	tx: Tx,
	ctx: ProfiledContext,
	input: unknown,
): Promise<GoalList> {
	const parsed = goalEditableSchema.safeParse(input);
	if (!parsed.success) throw fromZodError(parsed.error);
	const { goalIds } = parsed.data;

	const {
		rows: [profile],
	} = await tx.execute<{ currency: CurrencyCode }>(
		sql`UPDATE app.profile SET goals_chosen_at = ${ctx.now.toISOString()}
		RETURNING currency`,
	);
	if (!profile) throw new ApiError("profile_required");
	await lockGoalLimit(tx, ctx);
	const { rows: goals } = await tx.execute<{ id: string; state: GoalState }>(
		sql`SELECT id, state FROM app.goals ORDER BY id FOR UPDATE`,
	);
	const activeIds = goals
		.filter((goal) => goal.state === "active")
		.map((goal) => goal.id);
	const issue = choiceIssue(goalIds, activeIds, goalLimit(ctx));
	if (issue !== null)
		throw new ApiError("validation_failed", { fields: { goalIds: issue } });

	await tx.execute(
		sql`UPDATE app.goals SET keep_editable = NOT keep_editable
		WHERE keep_editable <> (id = ANY(${sql.param(goalIds)}::uuid[]))`,
	);
	return { ...(await listGoals(tx, ctx)), currency: profile.currency };
}
