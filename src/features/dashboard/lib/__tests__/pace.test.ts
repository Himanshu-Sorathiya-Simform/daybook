import { describe, expect, test } from "vitest";

import { AXIS_DAYS } from "@/components/data/DayStrip";
import { dashboardAnswer, novemberAnswer } from "./fixtures";
import { PACE_HEIGHT, paceView } from "../pace";

const FORMATS = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
} as const;
const OCTOBER = dashboardAnswer();
const NOVEMBER = novemberAnswer();

type Series = {
	name: string;
	data: (number | { value: number; symbol: string; symbolSize: number })[];
};
const seriesOf = (view: ReturnType<typeof paceView>) =>
	(view.option as { series: Series[] }).series;
const axisOf = (view: ReturnType<typeof paceView>) =>
	(
		view.option as {
			xAxis: {
				data: string[];
				axisLabel: { formatter: (v: string) => string };
			};
		}
	).xAxis;
const plain = (series: Series) =>
	series.data.map((point) => (typeof point === "number" ? point : point.value));

describe("golden October (F08 section 5, AC-F08-28)", () => {
	const view = paceView(OCTOBER, "2026-11-02", FORMATS);

	test("N is the last day of a past month", () => {
		expect(view.day).toBe(31);
	});

	test("the sentence and the label are F08's own", () => {
		expect(view.sentence).toBe(
			"By day 31 you had spent ₹31,168.00, ₹3,119.00 more than by the same day in September.",
		);
		expect(view.label).toBe(
			"Running total: ₹31,168.00 by day 31, against ₹28,049.00 in September.",
		);
	});

	test("the legend names both months", () => {
		expect(view.names).toEqual({ current: "October", previous: "September" });
	});

	test("two lines: the month first, then the month before", () => {
		const [current, previous] = seriesOf(view);
		expect(current?.name).toBe("October");
		expect(previous?.name).toBe("September");
		expect(seriesOf(view)).toHaveLength(2);
	});

	test("the month's line is the running total of Out, day by day, to 31,168.00", () => {
		const totals = plain(seriesOf(view)[0] as Series);
		expect(totals).toHaveLength(31);
		expect(totals[0]).toBe(1800000);
		expect(totals[3]).toBe(1800000 + 230000);
		expect(totals[8]).toBe(1800000 + 230000 + 64900 + 450000 - 150000);
		expect(totals[30]).toBe(3116800);
	});

	test("a refund day lowers the total", () => {
		const totals = plain(seriesOf(view)[0] as Series);
		expect(totals[8] as number).toBeLessThan(totals[7] as number);
	});

	test("the month before runs through its whole length, to 28,049.00", () => {
		const totals = plain(seriesOf(view)[1] as Series);
		expect(totals).toHaveLength(30);
		expect(totals[29]).toBe(2804900);
		expect(totals[0]).toBe(1800000);
	});

	test("only the last day of the month's line carries a dot", () => {
		const data = (seriesOf(view)[0] as Series).data;
		expect(data[30]).toEqual({
			value: 3116800,
			symbol: "circle",
			symbolSize: 9,
		});
		expect(data.slice(0, 30).every((point) => typeof point === "number")).toBe(
			true,
		);
	});

	test("the line before has no dot, and the series draw none otherwise", () => {
		const [current, previous] = seriesOf(view) as (Series & {
			symbol: string;
		})[];
		expect(
			(previous as Series).data.every((point) => typeof point === "number"),
		).toBe(true);
		expect(current?.symbol).toBe("none");
		expect(previous?.symbol).toBe("none");
	});

	test("the month before is dashed and thinner; the month is solid", () => {
		const [current, previous] = seriesOf(view) as unknown as {
			lineStyle: { width: number; type?: string };
		}[];
		expect(previous?.lineStyle).toEqual({ width: 2, type: "dashed" });
		expect(current?.lineStyle).toEqual({ width: 2.5 });
	});

	test("the month draws over the month before", () => {
		const [current, previous] = seriesOf(view) as unknown as { z: number }[];
		expect((current as { z: number }).z).toBeGreaterThan(
			(previous as { z: number }).z,
		);
	});

	test("the days run 1 to 31 on a category axis, the line from its edge", () => {
		const axis = axisOf(view);
		expect(axis.data).toHaveLength(31);
		expect(axis.data[0]).toBe("1");
		expect(axis.data[30]).toBe("31");
		expect(
			(view.option as { xAxis: { boundaryGap: boolean } }).xAxis.boundaryGap,
		).toBe(false);
	});

	test("only days 1, 8, 15, 22 and 29 are numbered, as under the strip", () => {
		const { data, axisLabel } = axisOf(view);
		const labels = data.map((day) => axisLabel.formatter(day)).filter(Boolean);
		expect(labels).toEqual(["1", "8", "15", "22", "29"]);
		expect([...AXIS_DAYS]).toEqual([1, 8, 15, 22, 29]);
	});

	test("every label is asked for: none is skipped by ECharts' own spacing", () => {
		expect(
			(view.option as { xAxis: { axisLabel: { interval: number } } }).xAxis
				.axisLabel.interval,
		).toBe(0);
	});

	test("the value axis is hidden; the sentence says the figures", () => {
		expect((view.option as { yAxis: { show: boolean } }).yAxis.show).toBe(false);
	});

	test("the chart is not interactive: it has no tooltip to hover for", () => {
		for (const series of seriesOf(view) as unknown as { silent: boolean }[]) {
			expect(series.silent).toBe(true);
		}
		expect(view.option).not.toHaveProperty("tooltip");
	});

	test("names no colour of its own: the theme's palette paints it (BR-F09-16)", () => {
		const text = JSON.stringify(view.option);
		expect(text).not.toMatch(/#[0-9a-fA-F]{3,6}|rgb|color|itemStyle/);
	});

	test("reserves 128 px", () => {
		expect(PACE_HEIGHT).toBe(128);
	});
});

describe("golden November, to date (D-643)", () => {
	const view = paceView(NOVEMBER, "2026-11-02", FORMATS);

	test("N is today, 2 November", () => {
		expect(view.day).toBe(2);
	});

	test("the sentence compares with October's total by the same day", () => {
		expect(view.sentence).toBe(
			"By day 2 you had spent ₹18,420.00, ₹420.00 more than by the same day in October.",
		);
		expect(view.label).toBe(
			"Running total: ₹18,420.00 by day 2, against ₹18,000.00 in October.",
		);
		expect(view.names).toEqual({ current: "November", previous: "October" });
	});

	test("the month's line stops at today, with its dot there", () => {
		const data = (seriesOf(view)[0] as Series).data;
		expect(data).toHaveLength(2);
		expect(data[0]).toBe(1842000);
		expect(data[1]).toEqual({ value: 1842000, symbol: "circle", symbolSize: 9 });
	});

	test("October is drawn whole, 31 days, on a 31-day axis though November has 30", () => {
		expect(plain(seriesOf(view)[1] as Series)).toHaveLength(31);
		expect(axisOf(view).data).toHaveLength(31);
	});
});

describe("the edges of the month and the data", () => {
	const empty = (month: string, partial: boolean) =>
		({ month, partial, daily: [] }) as Parameters<typeof paceView>[0];

	test("a month with no Out is flat at zero, and the sentence says the same", () => {
		const view = paceView(empty("2026-10", false), "2026-11-02", FORMATS);
		expect(new Set(plain(seriesOf(view)[0] as Series))).toEqual(new Set([0]));
		expect(new Set(plain(seriesOf(view)[1] as Series))).toEqual(new Set([0]));
		expect(view.sentence).toBe(
			"By day 31 you had spent ₹0.00, the same as by the same day in September.",
		);
	});

	test("today is never past the month's end", () => {
		expect(paceView(empty("2026-11", true), "2026-11-45", FORMATS).day).toBe(30);
	});

	test("the first day of the month is a line of one point and a dot", () => {
		const view = paceView(
			{
				month: "2026-11",
				partial: true,
				daily: [{ date: "2026-11-01", outMinor: 500 }],
			},
			"2026-11-01",
			FORMATS,
		);
		expect(view.day).toBe(1);
		expect((seriesOf(view)[0] as Series).data).toEqual([
			{ value: 500, symbol: "circle", symbolSize: 9 },
		]);
	});

	test("a month before shorter than the day compared stays at its whole total (F08 BR-F08-31)", () => {
		// March's day 31 against February's 28 days.
		const view = paceView(
			{
				month: "2026-03",
				partial: false,
				daily: [
					{ date: "2026-02-10", outMinor: 1000 },
					{ date: "2026-03-05", outMinor: 4000 },
				],
			},
			"2026-04-02",
			FORMATS,
		);
		expect(view.sentence).toBe(
			"By day 31 you had spent ₹40.00, ₹30.00 more than by the same day in February.",
		);
		expect(plain(seriesOf(view)[1] as Series)).toHaveLength(28);
		expect(axisOf(view).data).toHaveLength(31);
	});

	test("a month before longer than the month is still drawn whole: the axis follows the longer", () => {
		const view = paceView(
			{ month: "2026-04", partial: false, daily: [] },
			"2026-11-02",
			FORMATS,
		);
		expect(plain(seriesOf(view)[1] as Series)).toHaveLength(31);
		expect(plain(seriesOf(view)[0] as Series)).toHaveLength(30);
		expect(axisOf(view).data).toHaveLength(31);
	});

	test("February in a leap year has 29 days", () => {
		const view = paceView(
			{ month: "2028-02", partial: false, daily: [] },
			"2028-03-02",
			FORMATS,
		);
		expect(view.day).toBe(29);
	});

	test("less than last month by the same day reads less", () => {
		const view = paceView(
			{
				month: "2026-11",
				partial: true,
				daily: [
					{ date: "2026-10-01", outMinor: 5000 },
					{ date: "2026-11-01", outMinor: 1000 },
				],
			},
			"2026-11-02",
			FORMATS,
		);
		expect(view.sentence).toBe(
			"By day 2 you had spent ₹10.00, ₹40.00 less than by the same day in October.",
		);
	});

	test("the same as last month by the same day reads so", () => {
		const view = paceView(
			{
				month: "2026-11",
				partial: true,
				daily: [
					{ date: "2026-10-01", outMinor: 1000 },
					{ date: "2026-11-01", outMinor: 1000 },
				],
			},
			"2026-11-02",
			FORMATS,
		);
		expect(view.sentence).toBe(
			"By day 2 you had spent ₹10.00, the same as by the same day in October.",
		);
	});

	test("a refund month can go below zero, and the line follows", () => {
		const view = paceView(
			{
				month: "2026-10",
				partial: false,
				daily: [{ date: "2026-10-09", outMinor: -150000 }],
			},
			"2026-11-02",
			FORMATS,
		);
		const totals = plain(seriesOf(view)[0] as Series);
		expect(totals[7]).toBe(0);
		expect(totals[8]).toBe(-150000);
		expect(view.sentence).toContain("−₹1,500.00");
	});

	test("the legend and sentence follow the date and number locale", () => {
		const view = paceView(OCTOBER, "2026-11-02", {
			currency: "INR",
			numberLocale: "de-DE",
			dateLocale: "de-DE",
		});
		expect(view.names).toEqual({ current: "Oktober", previous: "September" });
		expect(view.sentence).toContain("31.168,00");
	});

	test("the previous year's December for a January", () => {
		const view = paceView(
			{ month: "2026-01", partial: false, daily: [] },
			"2026-02-02",
			FORMATS,
		);
		expect(view.names).toEqual({ current: "January", previous: "December" });
	});
});

test("the chart keeps its edges close and its value axis out of sight, over one category a day", () => {
	expect(paceView(OCTOBER, "2026-11-02", FORMATS).option).toMatchObject({
		grid: { left: 4, right: 12, top: 10, bottom: 22 },
		xAxis: { type: "category" },
		yAxis: { type: "value", show: false },
	});
});

test("both are lines without marks, the month's own above the dashed one before it", () => {
	expect(paceView(OCTOBER, "2026-11-02", FORMATS).option).toMatchObject({
		series: [
			{
				type: "line",
				symbol: "none",
				silent: true,
				z: 3,
				lineStyle: { width: 2.5 },
			},
			{
				type: "line",
				symbol: "none",
				silent: true,
				z: 2,
				lineStyle: { width: 2, type: "dashed" },
			},
		],
	});
});
