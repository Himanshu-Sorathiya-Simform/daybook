import { amountMessage, formatAmountInput, parseAmount } from "@/lib/amount";
import { moneyOf } from "@/lib/budgets/labels";
import { monthOf } from "@/lib/budgets/months";
import { maxMinor } from "@/lib/currency";
import { formatShortDate } from "@/lib/date-format";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { goalPercentTenths } from "@/lib/goals/figures";
import { type GoalFormats, targetMonthName } from "@/lib/goals/labels";
import type { GoalShareInput } from "@/lib/goals/schemas";
import { shareSuggestions } from "@/lib/goals/suggest";
import { canAddMoney, datedNow } from "./money";
import { placeUnder } from "./place";

/** Share out's logic (BR-F06-26). */

/** Each Goal's amount as typed, by its id. */
export type ShareValues = Record<string, string>;
export type ShareMessages = Partial<Record<string, string>>;

/** The Goals to share between, in the page's order: active, unlocked and below their target. */
export const shareGoals = (items: readonly GoalItem[]): GoalItem[] =>
	items.filter((goal) => canAddMoney(goal) && goal.remainingMinor > 0);

/** Whether the summary offers "Share it out". */
export const canShareOut = ({
	items,
	summary,
}: Pick<GoalList, "items" | "summary">): boolean =>
	summary.unallocatedAllTimeMinor >= 0 && shareGoals(items).length > 0;

/** Each Goal's suggestion, together never more than is unallocated, and each at most what one
 * Transaction can hold (MON-5). A Goal without one starts empty. */
export function startShare(
	goals: readonly GoalItem[],
	unallocatedMinor: number,
	f: GoalFormats,
): ShareValues {
	return Object.fromEntries(
		shareSuggestions(goals, unallocatedMinor).map(({ goalId, amountMinor }) => [
			goalId,
			amountMinor > 0 ?
				formatAmountInput(Math.min(amountMinor, maxMinor(f.currency)), f)
			:	"",
		]),
	);
}

export type ShareReading = {
	/** The Goals that get something, in the page's order. */
	items: { goalId: string; amountMinor: number }[];
	totalMinor: number;
	messages: ShareMessages;
};

/** What the amounts come to. An empty one, or a zero, is nothing and no mistake. */
export function readShare(
	values: ShareValues,
	goals: readonly Pick<GoalItem, "id">[],
	f: GoalFormats,
): ShareReading {
	const reading: ShareReading = { items: [], totalMinor: 0, messages: {} };
	for (const { id } of goals) {
		const amount = parseAmount(values[id] ?? "", f);
		if (amount.ok) {
			reading.items.push({ goalId: id, amountMinor: amount.minor });
			reading.totalMinor += amount.minor;
		} else if (amount.error !== "required" && amount.error !== "zero")
			reading.messages[id] = amountMessage(amount.error, f);
	}
	return reading;
}

/** Why a Goal's amount was suggested. */
export function shareReason(goal: GoalItem, f: GoalFormats): string {
	const { requiredStatus, startNowMinor, paceMinor, targetDate } = goal;
	if (requiredStatus === "dueThisMonth" && targetDate !== null)
		return `due by ${formatShortDate(targetDate, f)}`;
	if (startNowMinor === 0) return "on time this month";
	if (startNowMinor !== null && targetDate !== null)
		return `${moneyOf(startNowMinor, f)} keeps ${targetMonthName(monthOf(targetDate), f)} on time`;
	return paceMinor !== null && paceMinor > 0 ?
			`your usual month is ${moneyOf(paceMinor, f)}`
		:	"no usual amount yet";
}

/** The Goal's percent with `amountMinor` more, in tenths. */
export const sharedTenths = (goal: GoalItem, amountMinor: number): number =>
	goalPercentTenths(goal.progressMinor + amountMinor, goal.targetMinor);

const goalCount = (count: number) => (count === 1 ? "1 Goal" : `${count} Goals`);

/** "₹10,000.00 to 2 Goals", for the button and the notice. */
export const sharedText = (
	totalMinor: number,
	count: number,
	f: GoalFormats,
): string => `${moneyOf(totalMinor, f)} to ${goalCount(count)}`;

/** "Add ₹10,000.00 to 2 Goals", or "Add to Goals" while the total is 0. */
export const shareLabel = (
	{ totalMinor, items }: ShareReading,
	f: GoalFormats,
): string =>
	totalMinor === 0 ? "Add to Goals" : (
		`Add ${sharedText(totalMinor, items.length, f)}`
	);

/** The request (F06 section 11), dated now. `idOf` gives each Goal's Transaction its id. */
export function shareBody(
	{ items }: ShareReading,
	{ idOf, now }: { idOf: (goalId: string) => string; now: Date },
	f: GoalFormats,
): GoalShareInput {
	return {
		items: items.map((item) => ({ ...item, id: idOf(item.goalId) })),
		currency: f.currency,
		...datedNow(now, f),
		createdAt: now.toISOString(),
	};
}

/** The server's messages under the amounts they are about: `items.1.amountMinor` is the second
 * Goal that was sent. */
export const placeShare = (
	fields: Record<string, string>,
	sent: ShareReading["items"],
) =>
	placeUnder<string>(
		fields,
		Object.fromEntries(
			sent.map(({ goalId }, index) => [`items.${index}.amountMinor`, goalId]),
		),
	);
