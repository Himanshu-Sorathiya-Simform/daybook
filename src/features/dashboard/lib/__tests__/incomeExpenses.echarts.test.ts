// @vitest-environment node
import { BarChart } from "echarts/charts";
import { AriaComponent, GridComponent, TooltipComponent } from "echarts/components";
import { type EChartsType, init, registerTheme, use } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { afterEach, beforeAll, describe, expect, test } from "vitest";

import { chartTheme } from "@/lib/charts/theme";
import { CHART_THEME_NAMES, CHART_TOKENS } from "@/lib/charts/tokens";
import { incomeExpensesView } from "../incomeExpenses";
import { dashboardAnswer } from "./fixtures";

// The option drawn by ECharts itself, server-side as SVG: what the option really makes, the part
// a mocked chart in the component tests cannot say. The page draws the same option and theme on
// a canvas.
beforeAll(() => {
	use([BarChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer]);
	registerTheme(CHART_THEME_NAMES.light, chartTheme("light"));
	registerTheme(CHART_THEME_NAMES.dark, chartTheme("dark"));
});

const FORMATS = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
} as const;

let chart: EChartsType | undefined;
afterEach(() => chart?.dispose());

function draw(
	outOfOctober: number | null = null,
	theme: "light" | "dark" = "light",
) {
	const answer = dashboardAnswer();
	const data =
		outOfOctober === null ? answer : (
			{
				...answer,
				incomeExpenses: answer.incomeExpenses.map((entry) =>
					entry.month === "2026-10" ?
						{ ...entry, outMinor: outOfOctober }
					:	entry,
				),
			}
		);
	const view = incomeExpensesView(data, FORMATS);
	chart = init(null, CHART_THEME_NAMES[theme], {
		renderer: "svg",
		ssr: true,
		width: 600,
		height: 232,
	});
	chart.setOption({ ...view.option, animation: false });
	return chart.renderToSVGString();
}

type Bar = { fill: string; series: number; month: number; ys: number[] };
function bars(svg: string): Bar[] {
	return [
		...svg.matchAll(
			/<path d="([^"]*)" fill="(#[0-9a-f]{6})" ecmeta_series_index="(\d)" ecmeta_data_index="(\d+)"/g,
		),
	].map(([, d, fill, series, month]) => ({
		fill: fill!,
		series: Number(series),
		month: Number(month),
		ys: [...d!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, , y]) =>
			Number(y),
		),
	}));
}
const labels = (svg: string) =>
	[
		...svg.matchAll(
			/translate\(([\d.]+) ([\d.]+)\)" fill="#[0-9a-f]{6}">([^<]+)<\/text>/g,
		),
	].map(([, x, y, text]) => ({ x: Number(x), y: Number(y), text }));
const axisLine = (svg: string) =>
	/<path d="M[\d.]+ ([\d.]+)L[\d.]+ [\d.]+" fill="none"[^>]*stroke="(#[0-9a-f]{6})" stroke-width="1.5"/.exec(
		svg,
	);

describe("golden October drawn by ECharts (AC-F08-33)", () => {
	test("draws Income in the accent and Spending in the neutral", () => {
		const drawn = bars(draw());
		expect(
			new Set(drawn.filter((bar) => bar.series === 0).map((bar) => bar.fill)),
		).toEqual(new Set([CHART_TOKENS.light.accent]));
		expect(
			new Set(drawn.filter((bar) => bar.series === 1).map((bar) => bar.fill)),
		).toEqual(new Set([CHART_TOKENS.light.bar]));
	});

	test("draws them the other way round in dark, in the dark palette", () => {
		const drawn = bars(draw(null, "dark"));
		expect(drawn.find((bar) => bar.series === 0)?.fill).toBe(
			CHART_TOKENS.dark.accent,
		);
		expect(drawn.find((bar) => bar.series === 1)?.fill).toBe(
			CHART_TOKENS.dark.bar,
		);
	});

	test("draws a bar for each of the 12 months and both series", () => {
		const drawn = bars(draw());
		expect(drawn.filter((bar) => bar.series === 0)).toHaveLength(12);
		expect(drawn.filter((bar) => bar.series === 1)).toHaveLength(12);
	});

	test("October's spending bar is as tall as its share of September's income", () => {
		const drawn = bars(draw());
		const height = (series: number, month: number) => {
			const { ys } = drawn.find(
				(bar) => bar.series === series && bar.month === month,
			)!;
			return Math.max(...ys) - Math.min(...ys);
		};
		// 85,000.00 against 97,000.00 income and 31,168.00 against 28,049.00 spending.
		expect(height(0, 11) / height(0, 10)).toBeCloseTo(85000 / 97000, 1);
		expect(height(1, 11) / height(0, 10)).toBeCloseTo(31168 / 97000, 1);
		expect(height(0, 0)).toBe(0);
	});

	test("draws the axis in the ink, 1.5 wide, with the quiet ink for the month names", () => {
		const svg = draw();
		expect(axisLine(svg)?.[2]).toBe(CHART_TOKENS.light.ink);
		expect(labels(svg).length).toBeGreaterThan(0);
		expect(svg).toContain(`fill="${CHART_TOKENS.light.ink3}"`);
	});

	test("names 12 months, left to right", () => {
		const names = labels(draw());
		expect(names.map((label) => label.text)).toEqual([
			"Nov",
			"Dec",
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sept",
			"Oct",
		]);
		const xs = names.map((label) => label.x);
		expect(xs).toEqual([...xs].sort((a, b) => a - b));
	});

	test("draws a grid of no value axis: no value labels, only the 12 names", () => {
		expect(labels(draw())).toHaveLength(12);
	});
});

describe("negative spending drawn by ECharts (BR-F08-12)", () => {
	test("goes below the axis line, and the month names stay below the bars", () => {
		const svg = draw(-150000);
		const axisY = Number(axisLine(svg)?.[1]);
		const spending = bars(svg).find(
			(bar) => bar.series === 1 && bar.month === 11,
		)!;
		// The refund bar hangs from the axis line down.
		expect(Math.min(...spending.ys)).toBeGreaterThanOrEqual(axisY - 0.5);
		expect(Math.max(...spending.ys)).toBeGreaterThan(axisY + 1);
		// Names are under the lowest bar, never over it.
		for (const label of labels(svg))
			expect(label.y).toBeGreaterThan(Math.max(...spending.ys));
	});

	test("income bars still rise above the axis line", () => {
		const svg = draw(-150000);
		const axisY = Number(axisLine(svg)?.[1]);
		const income = bars(svg).find(
			(bar) => bar.series === 0 && bar.month === 11,
		)!;
		expect(Math.min(...income.ys)).toBeLessThan(axisY - 10);
	});
});
