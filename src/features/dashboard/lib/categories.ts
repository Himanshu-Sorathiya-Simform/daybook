import type { CategoryBarItem } from "@/components/data/CategoryBars";
import type { FigureTableRow } from "@/components/data/FigureTable";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import { type CategoryKey, categoryLabel } from "@/lib/categories";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMoney, formatPercent } from "@/lib/money";
import { transactionsHref } from "@/lib/transactions/url";

/** How many categories get a bar of their own; the rest are Other (BR-F08-11, D-116). */
export const BAR_CATEGORIES = 6;

type Spending = { category: CategoryKey; minor: number };

/** The categories with spending, largest first: a category with no spending is left out
 * (BR-F08-11), and a negative one, refunds above spending, stays and sorts last. */
function ranked(categories: DashboardAnswer["categories"]): Spending[] {
	return categories
		.filter((entry) => entry.outMinor !== 0)
		.map((entry) => ({
			category: entry.category as CategoryKey,
			minor: entry.outMinor,
		}))
		.sort((a, b) => b.minor - a.minor);
}

/** The month's Transactions in these categories (BR-F08-11). */
const categoryHref = (
	month: Month,
	currency: CurrencyCode,
	cat: readonly CategoryKey[],
) =>
	transactionsHref(
		{ from: firstDayOf(month), to: lastDayOf(month), cat: [...cat] },
		currency,
	);

/**
 * The bars of Spending by category (BR-F08-11, D-653): the top 6 categories by spending, then
 * Other for all the rest, which sums them, so the total stays the month's. When the category
 * Other is itself among the top 6, the rest join its bar, so there is one Other. A bar opens the
 * month's Transactions in its category; Other opens them for every category it groups.
 * Categories with no spending are left out. Without any, the list is empty.
 */
export function categoryBars(
	data: Pick<DashboardAnswer, "month" | "currency" | "categories">,
): CategoryBarItem[] {
	const all = ranked(data.categories);
	const top = all.slice(0, BAR_CATEGORIES);
	const rest = all.slice(BAR_CATEGORIES);
	const items = top.map((entry) => ({
		category: entry.category,
		minor: entry.minor,
		grouped: [entry.category],
	}));
	if (rest.length > 0) {
		const restMinor = rest.reduce((sum, entry) => sum + entry.minor, 0);
		const grouped = rest.map((entry) => entry.category);
		const other = items.find((item) => item.category === "other");
		if (other) {
			other.minor += restMinor;
			other.grouped.push(...grouped);
		} else if (restMinor !== 0) {
			items.push({ category: "other", minor: restMinor, grouped });
		}
	}
	return items.map(({ category, minor, grouped }) => ({
		category,
		minor,
		href: categoryHref(data.month, data.currency, grouped),
	}));
}

/** Every category of the month, for View as table (D-117): its spending and its share of all the
 * spending, largest first. A category below zero shows its negative amount and a share of 0.0%. */
export function categoryRows(
	categories: DashboardAnswer["categories"],
	formats: { currency: CurrencyCode; numberLocale: string },
): FigureTableRow[] {
	const all = ranked(categories);
	const spending = all.reduce((sum, entry) => sum + Math.max(0, entry.minor), 0);
	return all.map((entry) => ({
		key: entry.category,
		head: categoryLabel(entry.category),
		cells: [
			formatMoney(entry.minor, formats.currency, formats.numberLocale),
			formatPercent(Math.max(0, entry.minor), spending, formats.numberLocale),
		],
	}));
}
