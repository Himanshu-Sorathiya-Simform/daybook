"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { useMediaQuery } from "@/hooks/useMediaQuery";
import { CHART_THEME_NAMES } from "@/lib/charts/tokens";
import { type EChartsCoreOption, type EChartsType, init } from "./echarts";

export type ChartCanvasProps = {
	/** What to draw. It names no colour of its own: the theme's palette paints it. */
	option: EChartsCoreOption;
	/** The chart's text for a screen reader, read as the canvas's label. */
	label: string;
	/** Called when a mark is pressed, with the series and the datum it is. A chart that sets it
	 * is interactive by pointer only: what a mark opens must also be reachable another way,
	 * such as a table (BR-F09-20). */
	onSelect?: (mark: ChartMark) => void;
};

/** The mark a press landed on. */
export type ChartMark = { seriesIndex: number; dataIndex: number };

/**
 * One ECharts instance in a box that fills its parent (BR-F09-14, BR-F09-15). It is created
 * when the box mounts and disposed when it unmounts, and resizes with its container. A new
 * `option` replaces the old one; a change of theme switches the live instance with ECharts 6's
 * `setTheme`, without recreating it. The canvas is labelled with `label`, through ECharts'
 * own `aria` and the box's `role="img"`, and animation is off for a user who prefers reduced
 * motion (BR-F09-18, BR-F09-20). Default export, for `next/dynamic`.
 */
export default function ChartCanvas({
	option,
	label,
	onSelect,
}: Readonly<ChartCanvasProps>) {
	const { resolvedTheme } = useTheme();
	const theme =
		resolvedTheme === "dark" ? CHART_THEME_NAMES.dark : CHART_THEME_NAMES.light;
	const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", false);
	const element = useRef<HTMLDivElement>(null);
	const chart = useRef<EChartsType | null>(null);
	// The theme the instance has, so a change is told from the first render.
	const shown = useRef(theme);
	// The latest handler, so the one listener on the instance never calls an old one.
	const selected = useRef(onSelect);
	useEffect(() => {
		selected.current = onSelect;
	}, [onSelect]);

	useEffect(() => {
		const box = element.current;
		if (!box) return;
		const instance = init(box, shown.current, { renderer: "canvas" });
		chart.current = instance;
		instance.on("click", (mark) => {
			const { seriesIndex, dataIndex } = mark as Partial<ChartMark>;
			if (seriesIndex === undefined || dataIndex === undefined) return;
			selected.current?.({ seriesIndex, dataIndex });
		});
		const observer =
			typeof ResizeObserver === "undefined" ? null : (
				new ResizeObserver(() => instance.resize())
			);
		observer?.observe(box);
		return () => {
			observer?.disconnect();
			instance.dispose();
			chart.current = null;
		};
	}, []);

	useEffect(() => {
		chart.current?.setOption(
			{
				aria: { enabled: true, label: { description: label } },
				...option,
				animation: !reducedMotion,
			},
			{ notMerge: true },
		);
	}, [option, label, reducedMotion]);

	useEffect(() => {
		if (shown.current === theme) return;
		shown.current = theme;
		chart.current?.setTheme(theme);
	}, [theme]);

	return (
		<div
			ref={element}
			role="img"
			aria-label={label}
			className="size-full"
		/>
	);
}
