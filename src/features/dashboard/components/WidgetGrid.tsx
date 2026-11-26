"use client";

import type { ReactNode } from "react";

import { useElementWidth } from "@/hooks/useElementWidth";
import { useWideWindow } from "@/hooks/useWideWindow";
import { cn } from "@/lib/cn";
import { WIDE_COLUMNS, WIDE_GRID_WIDTH } from "@/lib/dashboard/layout";
import type { WidgetEntry } from "@/lib/dashboard/views";
import type { WidgetId } from "@/lib/dashboard/widgets";
import { placeWidgets } from "../lib/grid";

export type WidgetGridProps = {
	/** The widgets to show, in order: a view's visible ones (`shownWidgets`). */
	widgets: readonly WidgetEntry[];
	/** Whether the server drew the page wide, from the `daybook_wide` cookie (D-629). */
	initialWide: boolean;
	/** What fills a widget's box. */
	renderWidget: (id: WidgetId) => ReactNode;
	className?: string;
};

/**
 * The widget grid (F08 section 3, D-635): six columns from a grid width of 640 px, else one. Each
 * widget sits in a box placed with `calc()` of the grid's width and the registry's reserved
 * height, so the server draws the whole grid before anything is measured and nothing shifts when
 * it is. The server draws six columns when the device's cookie says wide and one otherwise; the
 * grid's own measured width, which a docked sidebar counts in (D-626), corrects it once, before
 * the first paint. The last widget of a row stretches to fill it.
 */
export function WidgetGrid({
	widgets,
	initialWide,
	renderWidget,
	className,
}: Readonly<WidgetGridProps>) {
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const wide = useWideWindow(initialWide);
	const columns =
		(
			width === null ? wide : width >= WIDE_GRID_WIDTH
		) ?
			WIDE_COLUMNS
		:	1;
	const { placements, height } = placeWidgets(widgets, columns);
	return (
		<div
			ref={ref}
			data-columns={columns}
			// The grid's height is the rows' sum, worked out from the registry's heights.
			style={{ height }}
			className={cn("relative", className)}
		>
			{placements.map((placement) => (
				<div
					key={placement.id}
					data-widget={placement.id}
					data-size={placement.size}
					{...(placement.stretched ? { "data-stretched": "" } : {})}
					// Each box is placed from the grid's width and its row, worked out at run time.
					style={{
						top: placement.top,
						left: placement.left,
						width: placement.width,
						height: placement.height,
					}}
					className="absolute"
				>
					{renderWidget(placement.id)}
				</div>
			))}
		</div>
	);
}
