import { moneyOf } from "@/lib/budgets/labels";
import type { GoalItem, GoalWritten } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalEditInput, GoalUndoInput } from "@/lib/goals/schemas";
import type { GoalWrite } from "./refresh";

/** A confirmed write, as the page learns of it: what the Goal was, for Undo to put back, what
 * was sent and what the server answered. */
export type Confirmed =
	| { kind: "create"; saved: GoalWritten }
	| { kind: "edit"; before: GoalItem; sent: GoalEditInput; saved: GoalWritten };

/** What Undo sends (BR-F06-32), and what it changes, for the reads that follow it. */
export type UndoPlan = { body: GoalUndoInput; changes: GoalWrite };

/** A notice for the page to show (BR-F06-31). */
export type WriteNotice = {
	/** The Goal it is about. */
	goalId: string;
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

/** The notice of a confirmed write, in BR-F06-31's words, with what Undo sends. */
export function confirmedNotice(write: Confirmed, f: GoalFormats): WriteNotice {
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
