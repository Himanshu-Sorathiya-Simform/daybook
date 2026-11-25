"use client";

import { Button } from "@/components/actions/Button";
import { MonthGrid } from "@/components/navigation/MonthGrid";
import type { Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMoneyWhole } from "@/lib/money";
import { PAGE_TEXT } from "../lib/messages";

export type DashboardMonthMenuProps = {
	/** The month the page shows. */
	value: Month;
	/** The profile's current month, the last that can be chosen. */
	current: Month;
	/** The month of the first Transaction, the first that can be chosen; `null` while no
	 * answer has told it. */
	earliest: Month | null;
	/** Each month's spending, from the dashboard answer; `undefined` while none has loaded. */
	months: DashboardAnswer["months"] | undefined;
	/** Whether the figures are on their way, so each month holds a skeleton in their place. */
	isLoading: boolean;
	currency: CurrencyCode;
	numberLocale: string;
	dateLocale: string;
	/** Shows a month; the menu closes after it. */
	onPick: (month: Month) => void;
	/** Closes the popover the menu sits in. */
	close: () => void;
};

/**
 * The month menu (BR-F08-32): a year with Previous year and Next year, and its twelve months,
 * each with its name and its spending in whole units ("₹28,049"). A month before the first
 * Transaction or after the current one is disabled, and under the grid sit the note about
 * that and This month. The current month is the bold one, named "this month" for a screen
 * reader (D-646).
 */
export function DashboardMonthMenu({
	value,
	current,
	earliest,
	months,
	isLoading,
	currency,
	numberLocale,
	dateLocale,
	onPick,
	close,
}: Readonly<DashboardMonthMenuProps>) {
	const figures: Partial<Record<Month, string>> = {};
	for (const { month, outMinor } of months ?? []) {
		figures[month] = formatMoneyWhole(outMinor, currency, numberLocale);
	}
	const pick = (month: Month) => {
		onPick(month);
		close();
	};
	return (
		<>
			<MonthGrid
				value={value}
				onChange={pick}
				range={{ first: earliest ?? value, last: current }}
				current={current}
				dateLocale={dateLocale}
				figures={figures}
				isLoadingFigures={months === undefined && isLoading}
				autoFocus
			/>
			<div className="border-line flex items-center gap-2 border-t pt-2">
				<span className="text-caption text-ink-3 flex-1">
					{PAGE_TEXT.gridCaption}
				</span>
				<Button
					size="sm"
					variant="secondary"
					onPress={() => pick(current)}
				>
					{PAGE_TEXT.thisMonth}
				</Button>
			</div>
		</>
	);
}
