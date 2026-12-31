import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { goalFigures, type GoalMoney } from "@/lib/goals/figures";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalRecord } from "@/lib/goals/model";
import { GOLDEN_GOALS, GOLDEN_TODAY } from "../../../../seed/golden";

/** The golden profile's formats on the golden day. */
export const GOLDEN_FORMATS: GoalFormats = {
	currency: "INR",
	numberLocale: "en-IN",
	dateLocale: "en-IN",
	today: GOLDEN_TODAY,
	timezone: "Asia/Kolkata",
};

/** What each golden Goal's Transactions add up to on 2 November (F06 section 5). */
const GOLDEN_MONEY = {
	emergencyFund: {
		progressMinor: 1000000,
		addedThisMonthMinor: 0,
		recentMonthsMinor: [500000, 500000, 0],
	},
	vacation: {
		progressMinor: 500000,
		addedThisMonthMinor: 0,
		recentMonthsMinor: [200000, 300000, 0],
	},
} as const satisfies Record<keyof typeof GOLDEN_GOALS, GoalMoney>;

/** A golden Goal as the API answers it. `record` and `money` change what it is made from, and
 * its figures follow by the server's own rules; `item` sets answered fields directly. */
export function goalItem(
	name: keyof typeof GOLDEN_GOALS,
	{
		record = {},
		money = {},
		item = {},
		today = GOLDEN_TODAY,
		timezone = "Asia/Kolkata",
	}: {
		record?: Partial<GoalRecord>;
		money?: Partial<GoalMoney>;
		item?: Partial<GoalItem>;
		today?: string;
		timezone?: string;
	} = {},
): GoalItem {
	const goal: GoalRecord = { ...GOLDEN_GOALS[name], ...record };
	return {
		...goal,
		...goalFigures(
			goal,
			{ ...GOLDEN_MONEY[name], ...money },
			{ today, timezone },
		),
		locked: false,
		lastAddedOn: name === "vacation" ? "2026-10-15" : "2026-10-02",
		transactionCount: name === "vacation" ? 3 : 2,
		...item,
	};
}

/** `GET /api/goals` on golden at 2 November (F06 section 5). */
export const GOLDEN_GOAL_LIST: GoalList = {
	items: [goalItem("vacation"), goalItem("emergencyFund")],
	summary: {
		activeCount: 2,
		limit: 3,
		lockedCount: 0,
		needsChoice: false,
		savedMinor: 1500000,
		unallocatedAllTimeMinor: 8936300,
		netSavingsAllTimeMinor: 10436300,
		toGoals: { thisMonthMinor: 0, lastMonthMinor: 700000 },
		keptMonthlyMinor: 6139150,
		spentMonthlyMinor: 2960850,
	},
	currency: "INR",
};
