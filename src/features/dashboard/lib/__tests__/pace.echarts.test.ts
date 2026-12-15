// @vitest-environment node
import { LineChart } from "echarts/charts";
import { AriaComponent, GridComponent } from "echarts/components";
import { type EChartsType, init, registerTheme, use } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { afterEach, beforeAll, describe, expect, test } from "vitest";

import { chartTheme } from "@/lib/charts/theme";
import { CHART_THEME_NAMES, CHART_TOKENS } from "@/lib/charts/tokens";
import { dashboardAnswer, novemberAnswer } from "./fixtures";
import { paceView } from "../pace";

// The Pace option drawn by ECharts itself, server-side as SVG: what the option really makes,
// the part a mocked chart in the component tests cannot say. The page draws it on a canvas
// with the same option and theme.
beforeAll(() => {
	use([LineChart, GridComponent, AriaComponent, SVGRenderer]);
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
	data: Parameters<typeof paceView>[0],
	today: string,
	theme: "light" | "dark" = "light",
) {
	const view = paceView(data, today, FORMATS);
	chart = init(null, CHART_THEME_NAMES[theme], {
		renderer: "svg",
		ssr: true,
		width: 600,
		height: 128,
	});
	chart.setOption({ ...view.option, animation: false });
	return { view, svg: chart.renderToSVGString() };
}

const strokes = (svg: string) =>
	[
		...svg.matchAll(
			/<path [^>]*?stroke="(#[0-9a-f]{6})" stroke-width="([\d.]+)"([^>]*)>/g,
		),
	].map(([, colour, width, rest]) => ({
		colour,
		width,
		dashed: /stroke-dasharray/.test(rest ?? ""),
	}));

describe("golden October drawn by ECharts (AC-F08-28)", () => {
	test("draws the month solid in the accent and the month before dashed in the neutral", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		const lines = strokes(svg).filter((stroke) => stroke.width !== "1.5");
		expect(lines).toEqual([
			{ colour: CHART_TOKENS.light.bar, width: "2", dashed: true },
			{ colour: CHART_TOKENS.light.accent, width: "2.5", dashed: false },
		]);
	});

	test("draws the day axis in the ink, 1.5 wide", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		expect(strokes(svg)).toContainEqual({
			colour: CHART_TOKENS.light.ink,
			width: "1.5",
			dashed: false,
		});
	});

	test("numbers days 1, 8, 15, 22 and 29, and no others", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		const labels = [...svg.matchAll(/<text [^>]*>(\d+)<\/text>/g)].map(
			([, text]) => text,
		);
		expect(labels).toEqual(["1", "8", "15", "22", "29"]);
	});

	test("labels are the quiet ink", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		expect(svg).toContain(`fill="${CHART_TOKENS.light.ink3}"`);
	});

	test("draws one dot, on the month's last day, in the accent", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		const dots = [
			...svg.matchAll(
				/ecmeta_series_index="(\d+)" ecmeta_data_index="(\d+)"/g,
			),
		];
		expect(dots.map(([, series, index]) => [series, index])).toEqual([
			["0", "30"],
		]);
		expect(svg).toMatch(
			new RegExp(
				`fill="${CHART_TOKENS.light.accent}" ecmeta_series_index="0"`,
			),
		);
	});

	test("draws no value axis labels or grid lines", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02");
		expect(svg).not.toContain(CHART_TOKENS.light.line);
		expect([...svg.matchAll(/<text /g)]).toHaveLength(5);
	});
});

describe("golden November, to date, drawn by ECharts", () => {
	test("the dot is on today, day 2, index 1", () => {
		const { svg } = draw(novemberAnswer(), "2026-11-02");
		const dots = [...svg.matchAll(/ecmeta_data_index="(\d+)"/g)].map(
			([, index]) => index,
		);
		expect(dots).toEqual(["1"]);
	});

	test("the axis runs 31 days: October is longer", () => {
		const { svg } = draw(novemberAnswer(), "2026-11-02");
		const labels = [...svg.matchAll(/<text [^>]*>(\d+)<\/text>/g)].map(
			([, text]) => text,
		);
		expect(labels).toEqual(["1", "8", "15", "22", "29"]);
	});
});

describe("the themes paint the same option (BR-F09-15, BR-F09-16)", () => {
	test("dark draws the dark palette", () => {
		const { svg } = draw(dashboardAnswer(), "2026-11-02", "dark");
		const lines = strokes(svg).filter((stroke) => stroke.width !== "1.5");
		expect(lines.map((line) => line.colour)).toEqual([
			CHART_TOKENS.dark.bar,
			CHART_TOKENS.dark.accent,
		]);
		expect(svg).toContain(`stroke="${CHART_TOKENS.dark.ink}"`);
		expect(svg).not.toContain(CHART_TOKENS.light.accent);
	});

	test("setTheme repaints the live chart without recreating it, keeping the option", () => {
		const { svg: light } = draw(dashboardAnswer(), "2026-11-02", "light");
		expect(light).toContain(CHART_TOKENS.light.accent);
		const instance = chart as EChartsType;
		instance.setTheme(CHART_THEME_NAMES.dark);
		const dark = instance.renderToSVGString();
		expect(chart).toBe(instance);
		expect(dark).toContain(CHART_TOKENS.dark.accent);
		expect(dark).toContain(CHART_TOKENS.dark.bar);
		expect(dark).not.toContain(CHART_TOKENS.light.accent);
		// The same two lines and the same dot: the option survived.
		expect(
			strokes(dark).filter((stroke) => stroke.width !== "1.5"),
		).toHaveLength(2);
		expect([...dark.matchAll(/ecmeta_data_index="30"/g)]).toHaveLength(1);
		instance.setTheme(CHART_THEME_NAMES.light);
		expect(instance.renderToSVGString()).toContain(CHART_TOKENS.light.accent);
	});
});
