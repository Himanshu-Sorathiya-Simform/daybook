"use client";

import type { ReactNode } from "react";

import { useElementWidth } from "@/hooks/useElementWidth";
import { useWideWindow } from "@/hooks/useWideWindow";
import { cn } from "@/lib/cn";
import { WIDE_COLUMNS, WIDE_GRID_WIDTH } from "@/lib/dashboard/layout";
import type { WidgetEntry } from "@/lib/dashboard/views";
import type { WidgetId } from "@/lib/dashboard/widgets";
import { type Placement, placeWidgets } from "../lib/grid";

export type WidgetGridProps = {
	/** The widgets to show, in order: a view's visible ones (`shownWidgets`). */
	widgets: readonly WidgetEntry[];
	/** Whether the server drew the page wide, from the `daybook_wide` cookie (D-629). */
	initialWide: boolean;
	/** What fills a widget's box. */
	renderWidget: (id: WidgetId) => ReactNode;
	/** Customize mode is open (BR-F08-25): each box gets an outline, dashed on a stretched widget,
	 * and moves and resizes animate for 260 ms (instant with reduced motion). */
	editing?: boolean;
	/** What sits over a widget's box while editing, its toolbar. */
	renderToolbar?: (placement: Placement) => ReactNode;
	className?: string;
};

/** A move or a resize animates the box's position and size together (BR-F08-25); the grid's own
 * height follows. Only while editing, so the correction after the first measure never slides. */
const MOTION =
	"transition-[left,top,width,height] duration-260 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none";

/**
 * The widget grid (F08 section 3, D-635): six columns from a grid width of 640 px, else one. Each
 * widget sits in a box placed with `calc()` of the grid's width and the registry's reserved
 * height, so the server draws the whole grid before anything is measured and nothing shifts when
 * it is. The server draws six columns when the device's cookie says wide and one otherwise; the
 * grid's own measured width, which a docked sidebar counts in (D-626), corrects it once, before
 * the first paint. The last widget of a row stretches to fill it. In Customize mode every box
 * is outlined, dashed when stretched, carries its toolbar, and animates its moves.
 */
export function WidgetGrid({
	widgets,
	initialWide,
	renderWidget,
	editing = false,
	renderToolbar,
	className,
}: Readonly<WidgetGridProps>) {
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const wide = useWideWindow(initialWide);
	const isWide = width === null ? wide : width >= WIDE_GRID_WIDTH;
	const columns = isWide ? WIDE_COLUMNS : 1;
	// Customize mode in one column makes room above each widget for its toolbar (D-664).
	const room = editing && columns === 1;
	const { placements, height } = placeWidgets(widgets, columns, { room });
	return (
		<div
			ref={ref}
			data-columns={columns}
			// The grid's height is the rows' sum, worked out from the registry's heights.
			style={{ height }}
			className={cn("relative", editing && MOTION, className)}
		>
			{placements.map((placement) => (
				<div
					key={placement.id}
					data-widget={placement.id}
					data-size={placement.size}
					{...(placement.stretched ? { "data-stretched": "" } : {})}
					{...(room ? { "data-room": "" } : {})}
					// Each box is placed from the grid's width and its row, worked out at run time.
					style={{
						top: placement.top,
						left: placement.left,
						width: placement.width,
						height: placement.height,
					}}
					className={cn(
						"group rounded-section absolute",
						editing && [
							MOTION,
							"outline-edge outline-[1.5px] outline-offset-3",
							placement.stretched ? "outline-dashed" : "outline-solid",
						],
					)}
				>
					{renderWidget(placement.id)}
					{editing && renderToolbar?.(placement)}
				</div>
			))}
		</div>
	);
}
