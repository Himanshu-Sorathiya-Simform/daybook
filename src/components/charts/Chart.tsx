"use client";

import type { EChartsCoreOption } from "echarts/core";
import dynamic from "next/dynamic";

import { Skeleton } from "@/components/feedback/Skeleton";

export type ChartProps = {
	/** What to draw: an ECharts option that names no colour (the theme paints it). */
	option: EChartsCoreOption;
	/** The chart's text for a screen reader (BR-F09-20). */
	label: string;
	/** The height it reserves before the chart's code arrives, in pixels, so nothing shifts
	 * (BR-F09-21, CLS). */
	height: number;
	className?: string;
};

// ECharts and its themes load only when a chart is on a page, in their own chunk (BR-F09-14).
const ChartCanvas = dynamic(() => import("./ChartCanvas"), {
	ssr: false,
	loading: () => <Skeleton className="h-full" />,
});

/**
 * A chart that holds its place while ECharts loads: a box of the reserved `height`, with a
 * skeleton in it until the chart's chunk arrives (BR-F09-21). The server draws only the box.
 */
export function Chart({ option, label, height, className }: Readonly<ChartProps>) {
	return (
		<div
			style={{ height }}
			className={className}
		>
			<ChartCanvas
				option={option}
				label={label}
			/>
		</div>
	);
}
