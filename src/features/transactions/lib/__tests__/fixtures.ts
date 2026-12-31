import { GOLDEN_GOALS } from "../../../../../seed/golden";
import type {
	BreakdownGroup,
	SummaryAnswer,
	TransactionAnswer,
	TransactionPageAnswer,
} from "../types";

export {
	GOLDEN_CATEGORIES,
	GOLDEN_PAYEES,
	named,
} from "@/lib/transactions/__tests__/payee-fixtures";

/** A Transaction as the API answers it: golden row #24, Swiggy 640.00 on 19 Oct, by default. */
export function row(overrides: Partial<TransactionAnswer> = {}): TransactionAnswer {
	return {
		id: "0192f0c4-7a1e-7c3b-9d2a-5b8e1f0a1c24",
		type: "expense",
		amountMinor: 64000,
		occurredAt: "2026-10-19T16:45:00.000Z",
		occurredOn: "2026-10-19",
		category: "food",
		goalId: null,
		goal: null,
		payee: "Swiggy",
		description: null,
		note: null,
		source: "manual",
		demo: false,
		subscriptionId: null,
		subscription: null,
		dueOn: null,
		edited: false,
		version: 1,
		createdAt: "2026-10-19T16:46:12.000Z",
		updatedAt: "2026-10-19T16:46:12.000Z",
		currency: "INR",
		...overrides,
	};
}

/** Golden's Vacation Goal, as a Transaction names it. */
export const VACATION = {
	id: GOLDEN_GOALS.vacation.id,
	name: "Vacation",
	icon: "plane",
	color: "teal",
} as const;

/** A Goal Transaction: golden row #22, 3,000.00 to Vacation on 15 Oct at 9:30 am, by default. */
export function goalRow(
	overrides: Partial<TransactionAnswer> = {},
): TransactionAnswer {
	return row({
		id: "0199a000-0000-7000-8000-000000000022",
		type: "goal_contribution",
		amountMinor: 300000,
		occurredOn: "2026-10-15",
		occurredAt: "2026-10-15T04:00:00.000Z",
		category: null,
		payee: null,
		goalId: VACATION.id,
		goal: VACATION,
		...overrides,
	});
}

/** A UUIDv7-shaped id ending in `n`, so tests can tell rows apart. */
export const idOf = (n: number) =>
	`0192f0c4-7a1e-7c3b-9d2a-${n.toString(16).padStart(12, "0")}`;

/** A list page: no groups or order (day grouping's), no cursors, unless given. */
export function page(
	overrides: Partial<TransactionPageAnswer> = {},
): TransactionPageAnswer {
	return {
		items: [],
		nextCursor: null,
		prevCursor: null,
		groups: [],
		order: null,
		currency: "INR",
		...overrides,
	};
}

const group = (
	key: string,
	outMinor: number,
	count: number,
	label: string | null = null,
): BreakdownGroup => ({
	key,
	label,
	count,
	outMinor,
});

/** Golden check A's summary at M1 with the panel's breakdowns (F03 section 5): October, 11
 * rows before Goal rows, and the breakdowns, which count no Goal row. */
export const CHECK_A_SUMMARY: SummaryAnswer = {
	count: 11,
	incomeMinor: 8500000,
	spendingMinor: 3116800,
	toGoalsMinor: 0,
	firstOn: "2026-10-01",
	lastOn: "2026-10-31",
	byCategory: [
		group("housing", 1800000, 1),
		group("food", 622000, 4),
		group("shopping", 300000, 2),
		group("entertainment", 214800, 2),
		group("transportation", 180000, 1),
	],
	byPayee: [
		group("sunrise apartments", 1800000, 1, "Sunrise Apartments"),
		group("croma", 300000, 2, "Croma"),
		group("bigbasket", 290000, 1, "BigBasket"),
		group("zomato", 230000, 1, "Zomato"),
		group("indian oil", 180000, 1, "Indian Oil"),
		group("amazon prime", 149900, 1, "Amazon Prime"),
	],
	currency: "INR",
};
