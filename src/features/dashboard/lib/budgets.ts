import {
	type Formats,
	headline,
	rowFigures,
	STATE_TONES,
} from "@/lib/budgets/labels";
import { type ExpenseCategory, stateLabel } from "@/lib/budgets/model";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import { categoryLabel } from "@/lib/categories";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { daysInMonth } from "@/lib/dashboard/figures";
import { formatMoney } from "@/lib/money";
import { transactionsHref } from "@/lib/transactions/url";
import { todayOfMonth } from "./summary";

/** How many categories with spending and no Budget the Not budgeted line names (BR-F08-09). */
export const NOT_BUDGETED_NAMED = 2;

/** One bar of the Budgets widget (BR-F08-09). */
export type BudgetBarRow = {
	category: ExpenseCategory;
	/** "Over by ₹1,220.00" or "₹950.00 left". */
	headline: string;
	/** The text colour of the row's state. */
	tone: string;
	utilizationTenths: number;
	/** "₹6,220.00 of ₹5,000.00 · 124.4% · Over budget": the state in words too. */
	figures: string;
	/** The month's Transactions in the category. */
	href: string;
	/** What a screen reader reads for the row's link. */
	name: string;
};

/** The top Budgets of the month as bars (BR-F08-09): F04's headline, figures and state, and a
 * link to the month's Transactions in the category. */
export function budgetBars(
	data: Pick<DashboardAnswer, "month" | "currency" | "budgets">,
	formats: Formats,
): BudgetBarRow[] {
	return data.budgets.top.map((row) => {
		const top = headline(row.limitMinor - row.spentMinor, formats);
		const figures = rowFigures(row, formats);
		return {
			category: row.category,
			headline: top,
			tone: STATE_TONES[stateLabel(row.utilizationTenths)],
			utilizationTenths: row.utilizationTenths,
			figures,
			href: transactionsHref(
				{
					from: firstDayOf(data.month),
					to: lastDayOf(data.month),
					cat: [row.category],
				},
				data.currency,
			),
			name: `${categoryLabel(row.category)}, ${top}, ${figures}`,
		};
	});
}

/** Today's share of the month, for each bar's marker, in the current month only (BR-F08-09). */
export function budgetsTodayShare(
	data: Pick<DashboardAnswer, "month" | "partial">,
	today: string,
): number | undefined {
	const day = todayOfMonth(data, today);
	return day === undefined ? undefined : day / daysInMonth(data.month);
}

/** The total under the bars (BR-F08-09): "Total budgeted", the figures of all the month's
 * Budgets together, and "Over by ₹2,168.00" or "₹1,500.00 left" with whether it is over. */
export function budgetsTotal(
	overall: DashboardAnswer["budgets"]["overall"],
	formats: Formats,
): { of: string; result: string; over: boolean } {
	const money = (minor: number) =>
		formatMoney(minor, formats.currency, formats.numberLocale);
	return {
		of: `${money(overall.spentMinor)} of ${money(overall.limitMinor)}`,
		result: headline(overall.limitMinor - overall.spentMinor, formats),
		over: overall.spentMinor > overall.limitMinor,
	};
}

/** "Not budgeted: Housing ₹18,000.00, Food ₹200.00 and 3 more" (BR-F08-09): the 2 largest
 * categories with spending and no Budget, and how many more there are. `null` when every
 * category with spending has a Budget. */
export function notBudgetedLine(
	unbudgeted: DashboardAnswer["budgets"]["unbudgeted"],
	formats: Formats,
): string | null {
	if (unbudgeted.length === 0) return null;
	const named = unbudgeted
		.slice(0, NOT_BUDGETED_NAMED)
		.map(
			(row) =>
				`${categoryLabel(row.category)} ${formatMoney(row.outMinor, formats.currency, formats.numberLocale)}`,
		)
		.join(", ");
	const more = unbudgeted.length - NOT_BUDGETED_NAMED;
	const rest = more > 0 ? ` and ${more} more` : "";
	return `Not budgeted: ${named}${rest}`;
}

/** The Budgets page for the month, for "View all" and "Add a Budget" (BR-F08-09). */
export const budgetsHref = (month: Month) => `/budgets?month=${month}`;
