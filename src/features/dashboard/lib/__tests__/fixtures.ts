import {
	GOLDEN_GOALS,
	GOLDEN_SUBSCRIPTIONS,
	goldenRow,
} from "../../../../../seed/golden";
import type {
	DashboardAnswer,
	DashboardGoal,
	LayoutAnswer,
} from "@/lib/dashboard/answers";
import { defaultWidgets } from "@/lib/dashboard/views";
import { GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import type { ListAnswer } from "@/lib/transactions/answers";
import type { Transaction } from "@/lib/transactions/model";

/** A Goal as the dashboard's answer carries it (BR-F08-13). */
export function dashboardGoal(goal: GoalItem): DashboardGoal {
	return {
		id: goal.id,
		name: goal.name,
		icon: goal.icon,
		color: goal.color,
		targetMinor: goal.targetMinor,
		targetDate: goal.targetDate,
		progressMinor: goal.progressMinor,
		percentTenths: goal.percentTenths,
		requiredMonthlyMinor: goal.requiredMonthlyMinor,
		requiredStatus: goal.requiredStatus,
		locked: goal.locked,
	};
}

/** The days of September and October whose Out is not 0 (F08 section 5), oldest first. */
const DAILY: DashboardAnswer["daily"] = [
	["2026-09-01", 1800000],
	["2026-09-03", 185000],
	["2026-09-05", 64900],
	["2026-09-08", 240000],
	["2026-09-10", 150000],
	["2026-09-12", 320000],
	["2026-09-20", 45000],
	["2026-10-01", 1800000],
	["2026-10-04", 230000],
	["2026-10-05", 64900],
	["2026-10-07", 450000],
	["2026-10-09", -150000],
	["2026-10-11", 180000],
	["2026-10-12", 149900],
	["2026-10-14", 290000],
	["2026-10-19", 64000],
	["2026-10-31", 38000],
].map(([date, outMinor]) => ({ date: String(date), outMinor: Number(outMinor) }));

const MONTHS_OF_OCTOBER = [
	"2025-11",
	"2025-12",
	"2026-01",
	"2026-02",
	"2026-03",
	"2026-04",
	"2026-05",
	"2026-06",
	"2026-07",
	"2026-08",
	"2026-09",
	"2026-10",
] as const;

/** `GET /api/dashboard?month=2026-10` on golden at 2 November (F08 section 5): spending
 * 31,168.00 against September's 28,049.00, income 85,000.00, Budgets 2 over, 1 at limit and 1
 * near, Coming up with four renewals, Vacation and Emergency fund. Investments are as before F07
 * (D-640). */
export function dashboardAnswer(
	changes: Partial<DashboardAnswer> = {},
): DashboardAnswer {
	return {
		month: "2026-10",
		partial: false,
		earliestMonth: "2026-09",
		accountEmpty: false,
		currency: "INR",
		spending: {
			outMinor: 3116800,
			previousOutMinor: 2804900,
			deltaMinor: 311900,
			deltaTenths: 111,
		},
		savings: {
			incomeMinor: 8500000,
			outMinor: 3116800,
			netMinor: 5383200,
			toGoalsMinor: 700000,
			unallocatedMinor: 4683200,
			rateTenths: 633,
			previous: { incomeMinor: 9700000, netMinor: 6895100, rateTenths: 711 },
		},
		daily: DAILY,
		months: [
			{ month: "2026-09", outMinor: 2804900 },
			{ month: "2026-10", outMinor: 3116800 },
			{ month: "2026-11", outMinor: 1842000 },
		],
		budgets: {
			overall: {
				limitMinor: 1100000,
				spentMinor: 1316800,
				utilizationTenths: 1197,
				state: "over",
			},
			summary: { over: 2, atLimit: 1, near: 1 },
			count: 4,
			top: [
				{
					category: "entertainment",
					limitMinor: 100000,
					spentMinor: 214800,
					utilizationTenths: 2148,
					state: "over",
				},
				{
					category: "food",
					limitMinor: 500000,
					spentMinor: 622000,
					utilizationTenths: 1244,
					state: "over",
				},
				{
					category: "shopping",
					limitMinor: 300000,
					spentMinor: 300000,
					utilizationTenths: 1000,
					state: "over",
				},
				{
					category: "transportation",
					limitMinor: 200000,
					spentMinor: 180000,
					utilizationTenths: 900,
					state: "warning",
				},
			],
			unbudgeted: [{ category: "housing", outMinor: 1800000 }],
		},
		categories: [
			{ category: "housing", outMinor: 1800000 },
			{ category: "food", outMinor: 622000 },
			{ category: "shopping", outMinor: 300000 },
			{ category: "entertainment", outMinor: 214800 },
			{ category: "transportation", outMinor: 180000 },
		],
		incomeExpenses: MONTHS_OF_OCTOBER.map((month) => ({
			month,
			incomeMinor:
				month === "2026-09" ? 9700000
				: month === "2026-10" ? 8500000
				: 0,
			outMinor:
				month === "2026-09" ? 2804900
				: month === "2026-10" ? 3116800
				: 0,
		})),
		goals: GOLDEN_GOAL_LIST.items.map(dashboardGoal),
		subscriptions: {
			monthlyMinor: 2027392,
			yearlyMinor: 24328700,
			count: 4,
			upcoming: [
				["netflix", "2026-11-05", 64900],
				["cultGym", "2026-11-10", 150000],
				["sunrise", "2026-12-01", 1800000],
				["amazonPrime", "2027-10-12", 149900],
			].map(([key, dueOn, amountMinor]) => ({
				subscriptionId:
					GOLDEN_SUBSCRIPTIONS[key as keyof typeof GOLDEN_SUBSCRIPTIONS]
						.id,
				name: GOLDEN_SUBSCRIPTIONS[key as keyof typeof GOLDEN_SUBSCRIPTIONS]
					.name,
				dueOn: String(dueOn),
				amountMinor: Number(amountMinor),
			})),
		},
		investments: null,
		recent: { items: [], groups: [] },
		...changes,
	};
}

/** `GET /api/dashboard?month=2026-11` on golden at 2 November (F08 section 5): 18,420.00 to
 * date against October's 31,168.00, no income yet, net savings below zero, every Budget within
 * limit, one bar on the day strip. */
export function novemberAnswer(
	changes: Partial<DashboardAnswer> = {},
): DashboardAnswer {
	const october = dashboardAnswer();
	return {
		...october,
		month: "2026-11",
		partial: true,
		spending: {
			outMinor: 1842000,
			previousOutMinor: 3116800,
			deltaMinor: -1274800,
			deltaTenths: -409,
		},
		savings: {
			incomeMinor: 0,
			outMinor: 1842000,
			netMinor: -1842000,
			toGoalsMinor: 0,
			unallocatedMinor: -1842000,
			rateTenths: null,
			previous: { incomeMinor: 8500000, netMinor: 5383200, rateTenths: 633 },
		},
		daily: [...october.daily, { date: "2026-11-01", outMinor: 1842000 }],
		budgets: {
			...october.budgets,
			summary: { over: 0, atLimit: 0, near: 0 },
		},
		...changes,
	};
}

/** The golden Goal of `goalId` as a row names it, or null. */
function goalOf(goalId: string | null): Transaction["goal"] {
	const goal = Object.values(GOLDEN_GOALS).find((each) => each.id === goalId);
	return goal ?
			{ id: goal.id, name: goal.name, icon: goal.icon, color: goal.color }
		:	null;
}

/** Golden row `number` as the list answers it. */
function listRow(number: number): Transaction {
	const row = goldenRow(number);
	return {
		id: row.id,
		type: row.type,
		amountMinor: row.amountMinor,
		occurredAt: row.occurredAt,
		occurredOn: row.occurredOn,
		category: row.category,
		goalId: row.goalId,
		goal: goalOf(row.goalId),
		payee: row.payee,
		description: row.description,
		note: row.note,
		source: row.source,
		demo: row.demo,
		subscriptionId: row.subscriptionId,
		dueOn: row.dueOn,
		edited: row.edited,
		version: row.version,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		subscription:
			row.subscriptionId === null ?
				null
			:	{ id: row.subscriptionId, name: row.payee ?? "" },
	};
}

/** Golden row #20, Amazon Prime's charge on 12 October (1,499.00), as the list answers it. */
export function amazonCharge(): Transaction {
	return listRow(20);
}

/** What Recent Transactions holds for golden October (F08 section 5): rows #25 to #18, newest
 * first, each on its own day, with the days' totals (BR-F03-56). */
export function goldenRecent(): DashboardAnswer["recent"] {
	const items = [25, 24, 23, 22, 21, 20, 19, 18].map(listRow);
	const total = (
		key: string,
		count: number,
		outMinor: number,
		toGoalsMinor = 0,
	) => ({ key, label: null, count, inMinor: 0, outMinor, toGoalsMinor });
	return {
		items,
		groups: [
			total("2026-10-31", 1, 38000),
			total("2026-10-19", 1, 64000),
			total("2026-10-18", 1, 0, -100000),
			total("2026-10-15", 1, 0, 300000),
			total("2026-10-14", 1, 290000),
			total("2026-10-12", 1, 149900),
			total("2026-10-11", 1, 180000),
			total("2026-10-09", 1, -150000),
		],
	};
}

/** `GET /api/transactions?from=2026-10-12&to=2026-10-12&limit=4`: the day's one row and its
 * day group's totals (BR-F03-56). */
export function dayAnswer(items: Transaction[] = [amazonCharge()]): ListAnswer {
	const out = items.reduce((sum, row) => sum + row.amountMinor, 0);
	return {
		items,
		nextCursor: null,
		prevCursor: null,
		groups:
			items.length === 0 ?
				[]
			:	[
					{
						key: "2026-10-12",
						label: null,
						count: items.length,
						inMinor: 0,
						outMinor: out,
						toGoalsMinor: 0,
					},
				],
		order: null,
		currency: "INR",
	};
}

/** `GET /api/layout` after one view was made (F08 section 15). */
export function layoutAnswer(
	views: LayoutAnswer["views"] = [
		{
			id: "0192f0c4-7a1e-7c3b-9d2a-000000000001",
			name: "Budget watch",
			widgets: defaultWidgets().map((widget) => ({
				...widget,
				size: widget.id === "budgets" ? 4 : widget.size,
				hidden: widget.id === "investments",
			})),
			changedAt: "2026-11-02T09:00:00.000Z",
		},
	],
): LayoutAnswer {
	return { views };
}
