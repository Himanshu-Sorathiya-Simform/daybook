import type { CurrencyCode } from "@/lib/currency";
import type { Transaction } from "@/lib/transactions/model";

import type { GoalFigures, GoalRecord } from "./model";

/** A Goal as the API answers it (F06 section 11): its stored fields, its figures and its lock. */
export type GoalItem = GoalRecord
	& GoalFigures & {
		locked: boolean;
		/** The latest day a contribution is dated, or `null`. */
		lastAddedOn: string | null;
		transactionCount: number;
	};

/** The summary of `GET /api/goals` (BR-F06-36). */
export type GoalSummary = {
	activeCount: number;
	/** The resolved `goals.active.max`, or `null` on Premium. */
	limit: number | null;
	lockedCount: number;
	needsChoice: boolean;
	/** The progress of every Goal, whatever its state. */
	savedMinor: number;
	unallocatedAllTimeMinor: number;
	/** The two above together: everything saved. */
	netSavingsAllTimeMinor: number;
	toGoals: { thisMonthMinor: number; lastMonthMinor: number };
	/** `null` before the first full month. */
	keptMonthlyMinor: number | null;
	spentMonthlyMinor: number | null;
};

/** `GET /api/goals` and `PUT /api/goals/editable`: every Goal, in the page's order. */
export type GoalList = {
	items: GoalItem[];
	summary: GoalSummary;
	currency: CurrencyCode;
};

/** A create or a change of one Goal, with the Transactions it wrote. */
export type GoalWritten = {
	goal: GoalItem;
	transactions: Transaction[];
	currency: CurrencyCode;
};

/** A take-out or a share out: every Goal it touched, and the Transactions it wrote. */
export type GoalMoneyMoved = {
	goals: GoalItem[];
	transactions: Transaction[];
	currency: CurrencyCode;
};

/** An Undo: every Goal it touched as it now is, and how many Transactions it deleted. */
export type GoalUndone = {
	goals: GoalItem[];
	deletedTransactions: number;
	currency: CurrencyCode;
};

export type GoalDeleted = { deletedTransactions: number };
