import { moneyOf } from "@/lib/budgets/labels";
import type { GoalItem, GoalMoneyMoved, GoalWritten } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalEditInput, GoalUndoInput } from "@/lib/goals/schemas";
import type { Transaction } from "@/lib/transactions/model";
import type { GoalWrite } from "./refresh";
import { sharedText } from "./share";

/** A confirmed write, as the page learns of it: what the Goal was, for Undo to put back, what
 * was sent and what the server answered. */
export type Confirmed =
	| { kind: "create"; saved: GoalWritten }
	| { kind: "edit"; before: GoalItem; sent: GoalEditInput; saved: GoalWritten }
	| { kind: "add"; before: GoalItem; saved: Transaction }
	| { kind: "take-out"; before: GoalItem; saved: GoalMoneyMoved }
	| { kind: "share"; saved: GoalMoneyMoved };

/** What Undo sends (BR-F06-32), and what it changes, for the reads that follow it. */
export type UndoPlan = { body: GoalUndoInput; changes: GoalWrite };

/** A notice for the page to show (BR-F06-31). */
export type WriteNotice = {
	/** The Goal it is about, or `null` for Share out, which is about several. */
	goalId: string | null;
	text: string;
	/** `null` when there is nothing to put back. */
	undo: UndoPlan | null;
};

type EarlierValues = Partial<
	Pick<GoalItem, "name" | "targetMinor" | "targetDate" | "icon" | "color">
> & { currency?: GoalWritten["currency"] };

/** The earlier value of each field an edit changed, or `null` when it changed none. */
function earlierValues(
	before: GoalItem,
	sent: GoalEditInput,
	currency: GoalWritten["currency"],
): EarlierValues | null {
	const values: EarlierValues = {};
	const changed = (
		field: "name" | "targetMinor" | "targetDate" | "icon" | "color",
	) => sent[field] !== undefined && sent[field] !== before[field];
	if (changed("name")) values.name = before.name;
	if (changed("targetMinor")) {
		values.targetMinor = before.targetMinor;
		values.currency = currency;
	}
	if (changed("targetDate")) values.targetDate = before.targetDate;
	if (changed("icon")) values.icon = before.icon;
	if (changed("color")) values.color = before.color;
	return Object.keys(values).length === 0 ? null : values;
}

/** The Goal a write is about, or `null` for Share out. */
export function writtenGoal(write: Confirmed): string | null {
	if (write.kind === "share") return null;
	return "before" in write ? write.before.id : write.saved.goal.id;
}

/** What Undo sends for a write that only moved money: every Transaction it wrote. */
const undoRows = (rows: readonly Transaction[]): UndoPlan => ({
	body: {
		transactions: rows.map(({ id, version }) => ({ id, version })),
		goal: null,
	},
	changes: {
		goals: "same",
		rows: rows.some((row) => row.type === "expense") ? "expense" : "goal",
	},
});

/** Where money taken out went: " ₹2,000.00 is back in your unallocated savings.", " …recorded as
 * spent at IndiGo." or " …moved to Emergency fund." */
function wentText(rows: readonly Transaction[], f: GoalFormats): string {
	const second = rows.find((row) => row.type !== "goal_withdrawal");
	const amount = moneyOf(rows[0]?.amountMinor ?? 0, f);
	if (!second) return ` ${amount} is back in your unallocated savings.`;
	return second.type === "expense" ?
			` ${amount} recorded as spent at ${second.payee}.`
		:	` ${amount} moved to ${second.goal?.name}.`;
}

/** The notice of a write that only moved money. It reads what the server wrote, which after no
 * answer can be what an earlier press sent. */
function moneyNotice(
	write: Extract<Confirmed, { kind: "add" | "take-out" | "share" }>,
	f: GoalFormats,
): WriteNotice {
	if (write.kind === "share") {
		const { transactions } = write.saved;
		const total = transactions.reduce((sum, row) => sum + row.amountMinor, 0);
		return {
			goalId: null,
			text: `Added ${sharedText(total, transactions.length, f)}.`,
			undo: undoRows(transactions),
		};
	}
	const { id: goalId, name, progressMinor, targetMinor } = write.before;
	if (write.kind === "add") {
		const { amountMinor } = write.saved;
		const isReached =
			progressMinor < targetMinor
			&& progressMinor + amountMinor >= targetMinor;
		return {
			goalId,
			text: `Added ${moneyOf(amountMinor, f)} to ${name}.${isReached ? " It has reached its target." : ""}`,
			undo: undoRows([write.saved]),
		};
	}
	const { transactions } = write.saved;
	return {
		goalId,
		text: `Took ${moneyOf(transactions[0]?.amountMinor ?? 0, f)} out of ${name}.${wentText(transactions, f)}`,
		undo: undoRows(transactions),
	};
}

/** The notice of a confirmed write, in BR-F06-31's words, with what Undo sends. */
export function confirmedNotice(write: Confirmed, f: GoalFormats): WriteNotice {
	if (write.kind !== "create" && write.kind !== "edit")
		return moneyNotice(write, f);
	const { goal, transactions, currency } = write.saved;
	const about = { id: goal.id, version: goal.version };
	if (write.kind === "create") {
		const opening = transactions[0];
		const added =
			opening ?
				` ${moneyOf(opening.amountMinor, f)} added from your unallocated savings.`
			:	"";
		return {
			goalId: goal.id,
			text: `${goal.name} created.${added}`,
			undo: {
				body: {
					transactions: transactions.map(({ id, version }) => ({
						id,
						version,
					})),
					goal: { ...about, previous: null },
				},
				changes: { goals: "count", rows: opening ? "goal" : "none" },
			},
		};
	}
	const previous = earlierValues(write.before, write.sent, currency);
	return {
		goalId: goal.id,
		text: `${goal.name} saved.`,
		// For an Undo `null` means "delete it", so an edit with nothing to put back has none.
		undo: previous && {
			body: { transactions: [], goal: { ...about, previous } },
			changes: { goals: "same", rows: "none" },
		},
	};
}
