import { STATE_LABELS, type StateLabel, stateLabel } from "@/lib/budgets/model";
import type { CurrencyCode } from "@/lib/currency";
import { formatMoney, formatPercent } from "@/lib/money";

/** What a page writes figures and months with: the profile's formats (MON-4, BR-F02-19). */
export type Formats = {
	currency: CurrencyCode;
	numberLocale: string;
	dateLocale: string;
};

/** An amount in the profile's currency and number format. */
export const moneyOf = (minor: number, f: Formats) =>
	formatMoney(minor, f.currency, f.numberLocale);

/** Tenths of a percent with one decimal, "124.4%" (BR-F04-08). */
export const percentOf = (tenths: number, f: Formats) =>
	formatPercent(tenths, 1000, f.numberLocale);

/** The text colour of a state: over in the over colour, At limit and Nearing limit in the
 * warning colour, On track plain (BR-F04-16). The words always say it too. */
export const STATE_TONES = {
	over: "text-neg",
	at: "text-warn",
	warning: "text-warn",
	ok: "text-ink",
} as const satisfies Record<StateLabel, string>;

/** A row's headline: "Over by ₹1,220.00" past the limit, else "₹950.00 left" (BR-F04-16). */
export function headline(remainingMinor: number, f: Formats): string {
	return remainingMinor < 0 ?
			`Over by ${moneyOf(-remainingMinor, f)}`
		:	`${moneyOf(remainingMinor, f)} left`;
}

type RowFigures = {
	spentMinor: number;
	limitMinor: number;
	utilizationTenths: number;
};

/** "₹6,220.00 of ₹5,000.00 · 124.4%", the start of a row's figures (BR-F04-16). */
export function spentOfLimit(row: RowFigures, f: Formats): string {
	return `${moneyOf(row.spentMinor, f)} of ${moneyOf(row.limitMinor, f)} · ${percentOf(row.utilizationTenths, f)}`;
}

/** "₹6,220.00 of ₹5,000.00 · 124.4% · Over budget": the state in words (BR-F04-16). */
export function rowFigures(row: RowFigures, f: Formats): string {
	return `${spentOfLimit(row, f)} · ${STATE_LABELS[stateLabel(row.utilizationTenths)]}`;
}
