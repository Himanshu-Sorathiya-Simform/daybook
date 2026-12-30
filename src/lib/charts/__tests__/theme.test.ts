import { describe, expect, test } from "vitest";

import { chartTheme } from "../theme";
import { CHART_TOKENS } from "../tokens";

describe("chartTheme (BR-F09-15, BR-F09-16)", () => {
	test.each(["light", "dark"] as const)(
		"the %s palette is current and income, previous and spending, positive, negative",
		(name) => {
			const colors = CHART_TOKENS[name];
			expect(chartTheme(name).color).toEqual([
				colors.accent,
				colors.bar,
				colors.pos,
				colors.neg,
			]);
		},
	);

	test("the two themes differ in every colour they paint", () => {
		expect(chartTheme("dark").color).not.toEqual(chartTheme("light").color);
		expect(chartTheme("dark").categoryAxis.axisLine.lineStyle.color).not.toBe(
			chartTheme("light").categoryAxis.axisLine.lineStyle.color,
		);
	});

	test("the background is clear, so a chart sits on its section", () => {
		expect(chartTheme("light").backgroundColor).toBe("transparent");
		expect(chartTheme("dark").backgroundColor).toBe("transparent");
	});

	test("the category axis is drawn in the ink, 1.5 wide, with the quiet ink for labels", () => {
		const { categoryAxis } = chartTheme("light");
		expect(categoryAxis.axisLine.show).toBe(true);
		expect(categoryAxis.axisLine.lineStyle).toEqual({
			color: CHART_TOKENS.light.ink,
			width: 1.5,
		});
		expect(categoryAxis.axisLabel.color).toBe(CHART_TOKENS.light.ink3);
		expect(categoryAxis.axisLabel.fontSize).toBe(11);
		expect(categoryAxis.axisTick.show).toBe(false);
		expect(categoryAxis.splitLine.show).toBe(false);
	});

	test("the value axis keeps hairlines and no line or ticks", () => {
		const { valueAxis } = chartTheme("dark");
		expect(valueAxis.axisLine.show).toBe(false);
		expect(valueAxis.axisTick.show).toBe(false);
		expect(valueAxis.axisLabel.fontSize).toBe(11);
		expect(valueAxis.splitLine.show).toBe(true);
		expect(valueAxis.splitLine.lineStyle.color).toBe(CHART_TOKENS.dark.line);
	});

	test("text is the quiet ink at 11px", () => {
		expect(chartTheme("light").textStyle).toMatchObject({
			color: CHART_TOKENS.light.ink3,
			fontSize: 11,
		});
	});

	test("takes the page's font, and sans-serif without one", () => {
		expect(chartTheme("light").textStyle.fontFamily).toBe("sans-serif");
		expect(chartTheme("light", "Inter, sans-serif").textStyle.fontFamily).toBe(
			"Inter, sans-serif",
		);
		expect(chartTheme("light", "Inter").categoryAxis.axisLabel.fontFamily).toBe(
			"Inter",
		);
	});

	test("a chart draws in over 400 ms", () => {
		expect(chartTheme("light").animationDuration).toBe(400);
	});

	test("every palette colour is a token: no colour of its own", () => {
		const tokens = Object.values(CHART_TOKENS.light);
		for (const colour of chartTheme("light").color)
			expect(tokens).toContain(colour);
	});

	test("a tooltip sits on the page's surface with a hairline and the ink, in each theme", () => {
		for (const name of ["light", "dark"] as const) {
			const { tooltip } = chartTheme(name);
			expect(tooltip.backgroundColor).toBe(CHART_TOKENS[name].page);
			expect(tooltip.borderColor).toBe(CHART_TOKENS[name].line);
			expect(tooltip.borderWidth).toBe(1);
			expect(tooltip.textStyle.color).toBe(CHART_TOKENS[name].ink);
			expect(tooltip.textStyle.fontSize).toBe(12);
		}
	});

	test("a tooltip has no shadow and takes the page's font", () => {
		const { tooltip } = chartTheme("light", "Inter");
		expect(tooltip.extraCssText).toBe("box-shadow: none;");
		expect(tooltip.textStyle.fontFamily).toBe("Inter");
	});
});
