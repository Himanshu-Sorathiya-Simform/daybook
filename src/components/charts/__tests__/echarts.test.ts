import { use as registerParts } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CHART_TOKENS } from "@/lib/charts/tokens";

// jsdom has no canvas to draw on, so the chart draws itself as SVG text, which needs no page.
registerParts([SVGRenderer]);

// The module reads the page's font once, as it loads, so each test loads it again.
beforeEach(() => {
	vi.resetModules();
	// ECharts asks a canvas for the width of its words, and estimates it without one.
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	document.body.style.fontFamily = "";
});

const OPTION = {
	animation: false,
	aria: { enabled: true, label: { description: "Out by month" } },
	tooltip: {},
	grid: {},
	xAxis: { type: "category", data: ["Sep", "Oct"] },
	yAxis: { type: "value" },
	series: [
		{ type: "bar", data: [100, 200] },
		{ type: "line", data: [50, 150] },
	],
};

/** The chart as SVG text, drawn in `theme`, and what ECharts complained about. */
async function draw(theme: string) {
	const complaints = vi.spyOn(console, "error").mockImplementation(() => {});
	const { init } = await import("../echarts");
	const chart = init(null, theme, {
		renderer: "svg",
		ssr: true,
		width: 400,
		height: 200,
	});
	chart.setOption(OPTION);
	const svg = chart.renderToSVGString();
	chart.dispose();
	return { svg, complaints: complaints.mock.calls };
}

describe("the chart parts the app loads (BR-F09-14)", () => {
	test("draw bars and lines on a grid, with none missing", async () => {
		const { svg, complaints } = await draw("daybook-light");
		expect(complaints).toEqual([]);
		expect(svg).toContain("Sep");
		expect(svg).toContain("Oct");
	});
});

describe("the two themes (BR-F09-15)", () => {
	test.each(["light", "dark"] as const)(
		"daybook-%s paints the first two series and the axis from its own tokens",
		async (name) => {
			const { svg } = await draw(`daybook-${name}`);
			expect(svg).toContain(CHART_TOKENS[name].accent);
			expect(svg).toContain(CHART_TOKENS[name].bar);
			expect(svg).toContain(CHART_TOKENS[name].ink3);
			const other = name === "light" ? "dark" : "light";
			expect(svg).not.toContain(CHART_TOKENS[other].accent);
		},
	);

	test("write in the page's own font", async () => {
		document.body.style.fontFamily = "Probe";
		const { svg } = await draw("daybook-light");
		expect(svg).toContain("Probe");
	});

	test("write in a plain font on a page that names none", async () => {
		// jsdom's page always names one.
		vi.stubGlobal("getComputedStyle", () => ({ fontFamily: "" }));
		const { svg } = await draw("daybook-light");
		expect(svg).toContain("sans-serif");
	});

	test("load where there is no page at all, as on a server", async () => {
		vi.stubGlobal("document", undefined);
		await expect(import("../echarts")).resolves.toHaveProperty("init");
	});
});
