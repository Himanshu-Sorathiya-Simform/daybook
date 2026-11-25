import type { EChartsCoreOption } from "echarts/core";

import { AXIS_DAYS } from "@/components/data/DayStrip";
import { shiftMonth } from "@/lib/budgets/months";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import {
	daysInMonth,
	type FigureLocale,
	paceAt,
	paceLabel,
	paceSentence,
	runningTotals,
} from "@/lib/dashboard/figures";
import { formatMonth } from "@/lib/date-format";

/** The Pace chart's height in pixels, reserved before ECharts arrives (BR-F09-21). */
export const PACE_HEIGHT = 128;

/** What the Pace view shows (BR-F08-29, BR-F08-31): the chart's option and its text. */
export type PaceView = {
	option: EChartsCoreOption;
	/** The chart's label for a screen reader. */
	label: string;
	/** The sentence under the chart. */
	sentence: string;
	/** The legend's two month names. */
	names: { current: string; previous: string };
	/** N, the day of the dot: today in the current month, the last day of a past one. */
	day: number;
};

/**
 * The Pace view (BR-F08-29, BR-F08-31): a line chart of the running total of Out by day, the
 * month as a solid line to N with a dot on day N, and the month before as a dashed line through
 * its whole length. N is today in the current month and the last day of a past one. The
 * series carry no colours: the theme's palette paints the first (current) and second
 * (previous) alike in light and dark. The value axis is hidden, since the sentence and the
 * label say the figures; refunds can take the total below zero, where the line follows.
 */
export function paceView(
	{ month, partial, daily }: Pick<DashboardAnswer, "month" | "partial" | "daily">,
	today: string,
	locale: FigureLocale,
): PaceView {
	const previous = shiftMonth(month, -1);
	const length = daysInMonth(month);
	const day = partial ? Math.min(Number(today.slice(8, 10)), length) : length;
	const current = runningTotals(daily, month, day);
	const before = runningTotals(daily, previous, daysInMonth(previous));
	const figures = paceAt(daily, month, day);
	const names = {
		current: formatMonth(month, locale, "name"),
		previous: formatMonth(previous, locale, "name"),
	};
	const last = current.length - 1;

	const option: EChartsCoreOption = {
		grid: { left: 4, right: 12, top: 10, bottom: 22 },
		xAxis: {
			type: "category",
			boundaryGap: false,
			data: Array.from(
				{ length: Math.max(length, before.length) },
				(_, index) => String(index + 1),
			),
			axisLabel: {
				interval: 0,
				formatter: (value: string) =>
					AXIS_DAYS.has(Number(value)) ? value : "",
			},
		},
		yAxis: { type: "value", show: false },
		series: [
			{
				name: names.current,
				type: "line",
				data: current.map((value, index) =>
					index === last ?
						{ value, symbol: "circle", symbolSize: 9 }
					:	value,
				),
				symbol: "none",
				lineStyle: { width: 2.5 },
				silent: true,
				z: 3,
			},
			{
				name: names.previous,
				type: "line",
				data: before,
				symbol: "none",
				lineStyle: { width: 2, type: "dashed" },
				silent: true,
				z: 2,
			},
		],
	};
	return {
		option,
		label: paceLabel({ day, month }, figures, locale),
		sentence: paceSentence({ day, month }, figures, locale),
		names,
		day,
	};
}
