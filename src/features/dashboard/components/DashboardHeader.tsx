"use client";

import { MonthPicker } from "@/components/navigation/MonthPicker";
import { type Month, shiftMonth } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMonth, monthLabel } from "@/lib/date-format";
import { PAGE_TEXT } from "../lib/messages";
import { DashboardMonthMenu } from "./DashboardMonthMenu";

export type DashboardHeaderProps = {
	month: Month;
	current: Month;
	earliest: Month | null;
	months: DashboardAnswer["months"] | undefined;
	isLoadingMonths: boolean;
	currency: CurrencyCode;
	dateLocale: string;
	numberLocale: string;
	/** "as of 14:05" while offline, beside the title (section 10), or `null`. */
	asOf: string | null;
	onMonthChange: (month: Month) => void;
};

/**
 * The page's header (BR-F08-01): the title, with "as of" while offline, and the month control,
 * whose month opens the month menu. The current month reads "· to date". Previous stops at the
 * first month with a Transaction and Next at the current month; without an answer to say where
 * the first is, Previous waits. Below 768 px the month control takes its own row with 44 px
 * targets, by CSS, so the server render needs no width.
 */
export function DashboardHeader({
	month,
	current,
	earliest,
	months,
	isLoadingMonths,
	currency,
	dateLocale,
	numberLocale,
	asOf,
	onMonthChange,
}: Readonly<DashboardHeaderProps>) {
	return (
		<div className="flex flex-wrap items-center gap-3">
			<h1 className="text-title text-ink">{PAGE_TEXT.title}</h1>
			{asOf !== null && <span className="text-label text-ink-2">{asOf}</span>}
			<span className="flex-1" />
			<MonthPicker
				label={monthLabel(
					formatMonth(month, { dateLocale }),
					month === current,
				)}
				canPrev={earliest !== null && month > earliest}
				canNext={month < current}
				onPrev={() => onMonthChange(shiftMonth(month, -1))}
				onNext={() => onMonthChange(shiftMonth(month, 1))}
				gridLabel={PAGE_TEXT.gridLabel}
				grid={(close) => (
					<DashboardMonthMenu
						value={month}
						current={current}
						earliest={earliest}
						months={months}
						isLoading={isLoadingMonths}
						currency={currency}
						numberLocale={numberLocale}
						dateLocale={dateLocale}
						onPick={onMonthChange}
						close={close}
					/>
				)}
				stretch="phone"
				className="max-md:order-last"
			/>
		</div>
	);
}
