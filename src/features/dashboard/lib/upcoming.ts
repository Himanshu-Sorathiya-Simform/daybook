import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatShortDate } from "@/lib/date-format";
import { formatMoney } from "@/lib/money";
import type { CurrencyCode } from "@/lib/currency";

type Formats = {
	currency: CurrencyCode;
	numberLocale: string;
	dateLocale: string;
	today: string;
};

/** One renewal of Coming up (BR-F08-14): the Subscription, its due date, the year only when it
 * is not the current one ("12 Oct 2027"), and its amount. */
export type RenewalRow = {
	id: string;
	name: string;
	date: string;
	amountMinor: number;
};

export function renewalRows(
	upcoming: DashboardAnswer["subscriptions"]["upcoming"],
	formats: Formats,
): RenewalRow[] {
	return upcoming.map((renewal) => ({
		id: renewal.subscriptionId,
		name: renewal.name,
		date: formatShortDate(renewal.dueOn, formats),
		amountMinor: renewal.amountMinor,
	}));
}

/** "₹20,273.92 a month across 4 Subscriptions" (BR-F08-14): the monthly cost F05 counts. */
export function monthlyCostLine(
	subscriptions: Pick<DashboardAnswer["subscriptions"], "monthlyMinor" | "count">,
	formats: Pick<Formats, "currency" | "numberLocale">,
): string {
	const amount = formatMoney(
		subscriptions.monthlyMinor,
		formats.currency,
		formats.numberLocale,
	);
	const noun = subscriptions.count === 1 ? "Subscription" : "Subscriptions";
	return `${amount} a month across ${subscriptions.count} ${noun}`;
}
