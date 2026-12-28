import "server-only";
import { type SQL, sql } from "drizzle-orm";
import { firstDayOf, lastDayOf, type Month, shiftMonth } from "@/lib/budgets/months";
import type { GoalMoney } from "@/lib/goals/figures";
import type { GoalRecord } from "@/lib/goals/model";
import { safeInt } from "../../db/safe-int";
import { iso } from "../transactions/row";
import { TO_GOALS, toGoalsWithin } from "../transactions/totals";

/** A row of `app.goals`, aliased `goal`, as the API's stored fields (F06 section 3), built in SQL
 * as JSON. Amounts are text, read through `safeInt` (MON-6). */
const GOAL_JSON = sql.raw(`json_build_object(
	'id', goal.id, 'name', goal.name, 'targetMinor', goal.target_minor::text,
	'targetDate', goal.target_date::text, 'icon', goal.icon, 'color', goal.color,
	'state', goal.state, 'completedAt', ${iso("goal.completed_at")},
	'completedMinor', goal.completed_minor::text, 'archivedAt', ${iso("goal.archived_at")},
	'keepEditable', goal.keep_editable, 'demo', goal.demo, 'version', goal.version,
	'createdAt', ${iso("goal.created_at")}, 'updatedAt', ${iso("goal.updated_at")})`);

type GoalJson = Omit<GoalRecord, "targetMinor" | "completedMinor"> & {
	targetMinor: string;
	completedMinor: string | null;
};

type ReadJson = {
	goal: GoalJson;
	progress: string;
	thisMonth: string;
	recentMonths: string[];
	lastAddedOn: string | null;
	count: string;
};

/** A Goal with what its confirmed Transactions add up to. */
export type ReadGoal = {
	goal: GoalRecord;
	money: GoalMoney;
	lastAddedOn: string | null;
	transactionCount: number;
};

/**
 * Every Goal of the user with its money, as one JSON array, a subquery for a `SELECT`. Each
 * Goal's Transactions are read in one scan, which the partial index on user, Goal and date
 * serves. `month` is the current month, for what was added in it and in the 3 before it.
 * `through` leaves out Transactions dated after it.
 */
export function goalsSql(month: Month, through?: string): SQL {
	const added = (back: number) => {
		const each = shiftMonth(month, -back);
		return sql`${toGoalsWithin(firstDayOf(each), lastDayOf(each))}::text`;
	};
	const until =
		through === undefined ? sql`` : sql`AND occurred_on <= ${through}::date`;
	return sql`(SELECT coalesce(json_agg(json_build_object('goal', ${GOAL_JSON},
			'progress', money.progress, 'thisMonth', money.this_month,
			'recentMonths', money.recent_months, 'lastAddedOn', money.last_added_on,
			'count', money.count)), '[]'::json)
		FROM app.goals AS goal
		CROSS JOIN LATERAL (
			SELECT ${TO_GOALS}::text AS progress, ${added(0)} AS this_month,
				json_build_array(${added(1)}, ${added(2)}, ${added(3)}) AS recent_months,
				(max(occurred_on) FILTER (WHERE type = 'goal_contribution'))::text AS last_added_on,
				count(*)::text AS count
			FROM app.transactions WHERE goal_id = goal.id ${until}) AS money)`;
}

/** What `goalsSql` answers, read. */
export function readGoals(json: unknown): ReadGoal[] {
	return (json as ReadJson[]).map((each) => ({
		goal: {
			...each.goal,
			targetMinor: safeInt(each.goal.targetMinor),
			completedMinor:
				each.goal.completedMinor === null ?
					null
				:	safeInt(each.goal.completedMinor),
		},
		money: {
			progressMinor: safeInt(each.progress),
			addedThisMonthMinor: safeInt(each.thisMonth),
			recentMonthsMinor: each.recentMonths.map((amount) => safeInt(amount)),
		},
		lastAddedOn: each.lastAddedOn,
		transactionCount: safeInt(each.count),
	}));
}
