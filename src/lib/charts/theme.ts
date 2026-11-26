import { CHART_TOKENS, type ChartThemeName } from "./tokens";

/**
 * An ECharts theme built from the design tokens (BR-F09-15). Series take their colours from its
 * palette by role, in this order: the current period and income (accent), the previous period
 * and spending (bar), then positive and negative; no option names a colour of its own, so a
 * theme switch repaints every live chart (BR-F09-16). The axis line is the ink, labels the
 * quiet ink, and the background clear, so a chart sits on its section.
 */
export function chartTheme(name: ChartThemeName, fontFamily = "sans-serif") {
	const colors = CHART_TOKENS[name];
	return {
		color: [colors.accent, colors.bar, colors.pos, colors.neg],
		backgroundColor: "transparent",
		textStyle: { color: colors.ink3, fontFamily, fontSize: 11 },
		animationDuration: 400,
		tooltip: {
			backgroundColor: colors.page,
			borderColor: colors.line,
			borderWidth: 1,
			textStyle: { color: colors.ink, fontFamily, fontSize: 12 },
			extraCssText: "box-shadow: none;",
		},
		categoryAxis: {
			axisLine: { show: true, lineStyle: { color: colors.ink, width: 1.5 } },
			axisTick: { show: false },
			axisLabel: { color: colors.ink3, fontFamily, fontSize: 11 },
			splitLine: { show: false },
		},
		valueAxis: {
			axisLine: { show: false },
			axisTick: { show: false },
			axisLabel: { color: colors.ink3, fontFamily, fontSize: 11 },
			splitLine: { show: true, lineStyle: { color: colors.line } },
		},
	};
}
