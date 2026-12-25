import type { EChartsCoreOption } from "echarts/core";

import type { FigureTableRow } from "@/components/data/FigureTable";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMonth } from "@/lib/date-format";
import { formatMoney } from "@/lib/money";
import { transactionsHref } from "@/lib/transactions/url";
import { WIDGET_TEXT } from "./messages";

/** The chart's height in pixels, reserved before ECharts arrives (BR-F09-21): the bars and the
 * month names under them. The legend is HTML below it. */
export const INCOME_HEIGHT = 232;

type Formats = { currency: CurrencyCode; numberLocale: string; dateLocale: string };

/** What the chart and its table show (BR-F08-12, D-654). */
export type IncomeExpensesView = {
	option: EChartsCoreOption;
	/** The chart's label for a screen reader. */
	label: string;
	/** The 12 months of the chart, oldest first, for the table. */
	rows: FigureTableRow[];
	/** The month a press on a bar opens (`dataIndex` is the month's place), and the types of the
	 * series it is, as Transactions' `type` filter. */
	opens: (mark: { seriesIndex: number; dataIndex: number }) => string | null;
};

/**
 * Income against spending for the 12 months ending at the month (BR-F08-12, D-654): grouped
 * bars, Income first, with spending below zero when refunds exceeded it, the month names under
 * the bars, no value axis, and a tooltip with the month's two figures. The series name no
 * colour: the theme's palette paints Income in the accent and Spending in the neutral, in light
 * and dark. The category axis has two parts: its line, drawn at zero, and the names, drawn at the
 * bottom so a bar below zero never covers them. A press on a bar opens that month's
 * Transactions with its types.
 */
export function incomeExpensesView(
	data: Pick<DashboardAnswer, "incomeExpenses" | "currency">,
	formats: Formats,
): IncomeExpensesView {
	const months = data.incomeExpenses;
	const money = (minor: number) =>
		formatMoney(minor, formats.currency, formats.numberLocale);
	const names = months.map((entry) =>
		formatMonth(entry.month, formats, "shortName"),
	);
	const bars = (key: "incomeMinor" | "outMinor") =>
		months.map((entry) => {
			const value = entry[key];
			return value < 0 ?
					{ value, itemStyle: { borderRadius: [0, 0, 3, 3] } }
				:	value;
		});
	const option: EChartsCoreOption = {
		grid: { left: 4, right: 4, top: 8, bottom: 24 },
		tooltip: {
			trigger: "axis",
			axisPointer: { type: "shadow" },
			formatter: (params: unknown) => {
				const hovered = (params as { dataIndex: number }[])[0];
				const entry = hovered && months[hovered.dataIndex];
				if (!entry) return "";
				return [
					formatMonth(entry.month, formats, "long"),
					`${WIDGET_TEXT.income} ${money(entry.incomeMinor)}`,
					`${WIDGET_TEXT.spending} ${money(entry.outMinor)}`,
				].join("<br/>");
			},
		},
		xAxis: [
			{
				type: "category",
				data: names,
				axisLine: { onZero: true },
				axisLabel: { show: false },
			},
			{
				type: "category",
				data: names,
				position: "bottom",
				axisLine: { show: false },
				axisLabel: { interval: 0 },
			},
		],
		yAxis: { type: "value", show: false, splitLine: { show: false } },
		series: [
			{
				name: WIDGET_TEXT.income,
				type: "bar",
				xAxisIndex: 0,
				data: bars("incomeMinor"),
				itemStyle: { borderRadius: [3, 3, 0, 0] },
				cursor: "pointer",
			},
			{
				name: WIDGET_TEXT.spending,
				type: "bar",
				xAxisIndex: 0,
				data: bars("outMinor"),
				itemStyle: { borderRadius: [3, 3, 0, 0] },
				cursor: "pointer",
			},
		],
	};

	return {
		option,
		label: WIDGET_TEXT.incomeChartLabel,
		rows: months.map((entry) => ({
			key: entry.month,
			head: formatMonth(entry.month, formats, "long"),
			cells: [money(entry.incomeMinor), money(entry.outMinor)],
		})),
		opens: ({ seriesIndex, dataIndex }) => {
			const entry = months[dataIndex];
			if (!entry) return null;
			return monthHref(entry.month, data.currency, seriesIndex === 0);
		},
	};
}

/** A month's Transactions with a bar's types (BR-F08-12): income for the Income bar, expenses
 * and refunds for the Spending bar. */
export function monthHref(month: Month, currency: CurrencyCode, income: boolean) {
	return transactionsHref(
		{
			from: firstDayOf(month),
			to: lastDayOf(month),
			type: income ? ["income"] : ["expense", "refund"],
		},
		currency,
	);
}
