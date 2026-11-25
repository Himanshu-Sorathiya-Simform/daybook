"use client";

import { Money } from "@/components/data/Money";
import { budgetsLine, summaryNotes } from "@/lib/dashboard/figures";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMoney, formatPercent } from "@/lib/money";
import type { PageLocale } from "@/lib/profile";
import { PAGE_TEXT } from "../lib/messages";
import { incomeHref } from "../lib/summary";
import { FigureLink } from "./FigureLink";
import { NetSavingsSplit } from "./NetSavingsSplit";
import { FIGURES_GRID, SAVINGS_COLUMN } from "./summaryLayout";

export type SavingsPanelProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * The summary's right half (BR-F08-08): Income, Net savings and Savings rate for the month,
 * each with its note against the previous month (computed from the answer, so they match the
 * reports); where net savings went; and the Budgets line. Income opens the month's income
 * Transactions. The rate reads "—" without income.
 */
export function SavingsPanel({ data, locale }: Readonly<SavingsPanelProps>) {
	const { savings, month } = data;
	const notes = summaryNotes(
		{
			incomeMinor: savings.incomeMinor,
			netMinor: savings.netMinor,
			rateTenths: savings.rateTenths,
		},
		savings.previous,
		month,
		locale,
	);
	const rate =
		savings.rateTenths === null ?
			"—"
		:	formatPercent(savings.rateTenths, 1000, locale.numberLocale);
	const { currency, numberLocale } = locale;
	const money = (minor: number) => (
		<Money
			minor={minor}
			currency={currency}
			numberLocale={numberLocale}
		/>
	);
	const figures = [
		{
			label: PAGE_TEXT.income,
			note: notes.income,
			value: (
				<FigureLink
					href={incomeHref(month, currency)}
					label={`${formatMoney(savings.incomeMinor, currency, numberLocale)}, open these Transactions`}
				>
					{money(savings.incomeMinor)}
				</FigureLink>
			),
		},
		{
			label: PAGE_TEXT.netSavings,
			note: notes.net,
			value: money(savings.netMinor),
		},
		{
			label: PAGE_TEXT.savingsRate,
			note: notes.rate,
			value: <span className="figures">{rate}</span>,
		},
	];
	return (
		<div className={SAVINGS_COLUMN}>
			<div className={FIGURES_GRID}>
				{figures.map(({ label, note, value }) => (
					<div key={label}>
						<div className="text-label text-ink-2">{label}</div>
						<div className="text-figure mt-0.75 whitespace-nowrap">
							{value}
						</div>
						<div className="text-caption text-ink-3">{note}</div>
					</div>
				))}
			</div>
			<NetSavingsSplit
				savings={savings}
				month={month}
				currency={currency}
				numberLocale={numberLocale}
			/>
			<div className="flex items-baseline gap-2.5">
				<div className="text-label text-ink-2">
					{PAGE_TEXT.budgetsThisMonth}
				</div>
				<div className="text-body font-semibold">
					{budgetsLine(data.budgets.summary, data.budgets.count)}
				</div>
			</div>
		</div>
	);
}
