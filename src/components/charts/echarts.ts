import { BarChart, LineChart } from "echarts/charts";
import { AriaComponent, GridComponent, TooltipComponent } from "echarts/components";
import {
	type EChartsCoreOption,
	type EChartsType,
	init,
	registerTheme,
	use as registerParts,
} from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

import { chartTheme } from "@/lib/charts/theme";
import { CHART_THEME_NAMES } from "@/lib/charts/tokens";

/**
 * The core chart chunk (BR-F09-14, D-642): ECharts through its modular entry, with only the
 * parts the Dashboard's charts use, and the two themes, registered once on load (BR-F09-15). It
 * is imported only by `ChartCanvas`, which `Chart` loads lazily, so none of it is in a page's
 * first load. F09 adds the other parts of the chunk when it is built.
 */
registerParts([
	BarChart,
	LineChart,
	GridComponent,
	TooltipComponent,
	AriaComponent,
	CanvasRenderer,
]);

// A canvas has no CSS to inherit a font from: read the page's own.
const font =
	typeof document === "undefined" ? undefined : (
		getComputedStyle(document.body).fontFamily || undefined
	);
registerTheme(CHART_THEME_NAMES.light, chartTheme("light", font));
registerTheme(CHART_THEME_NAMES.dark, chartTheme("dark", font));

export { init };
export type { EChartsCoreOption, EChartsType };
