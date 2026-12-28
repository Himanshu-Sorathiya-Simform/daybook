import type { PayeeItem } from "../suggestions";
import type {
	BreakdownGroup,
	PayeesAnswer,
	SummaryAnswer,
	TransactionAnswer,
	TransactionPageAnswer,
} from "../types";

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

const item = (
	payee: string,
	count: number,
	lastUsedOn: string,
	lastType: PayeeItem["lastType"],
	lastCategory: PayeeItem["lastCategory"],
	lastExpense: PayeeItem["lastExpense"],
): PayeeItem => ({ payee, count, lastUsedOn, lastType, lastCategory, lastExpense });

/** A payee's newest expense: its amount in minor units and its category. */
const spent = (
	amountMinor: number,
	category: NonNullable<PayeeItem["lastExpense"]>["category"],
) => ({ amountMinor, category });

/** `/api/payees` on golden's M1 rows at 2026-11-02, in BR-F03-44's order: count, then last
 * use, then key (docs/03-golden-dataset.md). `lastExpense` is each payee's newest expense row
 * (D-451): Croma's newest row is the refund #18, so its is #17; Acme Corp and Studio Nine have
 * only income. */
export const GOLDEN_PAYEES: PayeeItem[] = [
	item("Swiggy", 4, "2026-11-01", "expense", "food", spent(42000, "food")),
	item(
		"Sunrise Apartments",
		3,
		"2026-11-01",
		"expense",
		"housing",
		spent(1800000, "housing"),
	),
	item("BigBasket", 2, "2026-10-14", "expense", "food", spent(290000, "food")),
	item("Croma", 2, "2026-10-09", "refund", "shopping", spent(450000, "shopping")),
	item(
		"Netflix",
		2,
		"2026-10-05",
		"expense",
		"entertainment",
		spent(64900, "entertainment"),
	),
	item("Acme Corp", 2, "2026-10-01", "income", "salary", null),
	item(
		"Amazon Prime",
		1,
		"2026-10-12",
		"expense",
		"entertainment",
		spent(149900, "entertainment"),
	),
	item(
		"Indian Oil",
		1,
		"2026-10-11",
		"expense",
		"transportation",
		spent(180000, "transportation"),
	),
	item("Zomato", 1, "2026-10-04", "expense", "food", spent(230000, "food")),
	item("Studio Nine", 1, "2026-09-25", "income", "freelance", null),
	item(
		"Uber",
		1,
		"2026-09-20",
		"expense",
		"transportation",
		spent(45000, "transportation"),
	),
	item("Cult Gym", 1, "2026-09-10", "expense", "health", spent(150000, "health")),
	item(
		"Myntra",
		1,
		"2026-09-08",
		"expense",
		"shopping",
		spent(240000, "shopping"),
	),
];

/** The golden category counts (F03 section 5). */
export const GOLDEN_CATEGORIES: NonNullable<PayeesAnswer["categories"]> = [
	{ key: "food", count: 7 },
	{ key: "entertainment", count: 3 },
	{ key: "housing", count: 3 },
	{ key: "shopping", count: 3 },
	{ key: "salary", count: 2 },
	{ key: "transportation", count: 2 },
	{ key: "freelance", count: 1 },
	{ key: "health", count: 1 },
];

/** A payee suggestion with made-up figures, for lists that only test matching. */
export const named = (payee: string): PayeeItem =>
	item(payee, 1, "2026-10-01", "expense", "food", spent(10000, "food"));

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
