import { packRows, WIDE_COLUMNS } from "@/lib/dashboard/layout";
import type { WidgetEntry } from "@/lib/dashboard/views";
import type { WidgetId, WidgetSize } from "@/lib/dashboard/widgets";

/** The space between widgets, in pixels, across and down (F08 section 3). */
export const GRID_GAP = 20;

/** Where one widget sits in the grid: `left` and `width` are CSS lengths worked out from the
 * grid's own width, so the server draws them before anything is measured; `top` and `height`
 * are pixels, since every widget reserves its height (CLS). */
export type Placement = {
	id: WidgetId;
	size: WidgetSize;
	top: number;
	height: number;
	left: string;
	width: string;
	/** The last widget of a row, filling it beyond its size (drawn, never stored). */
	stretched: boolean;
};

/** `columns` columns of the grid's width, with the gaps between them taken out. */
const columnsWidth = (columns: number) =>
	`(100% - ${(WIDE_COLUMNS - 1) * GRID_GAP}px) / ${WIDE_COLUMNS} * ${columns}`;

/**
 * Places the widgets of a view (F08 section 3): `packRows` makes the rows, and each widget gets
 * its column and span as `calc()` of the grid's width, and its row's top and height in pixels.
 * With one column (a narrow grid) every widget is the full width on a row of its own. `height` is
 * the whole grid's, the rows and the gaps between them.
 */
export function placeWidgets(
	widgets: readonly WidgetEntry[],
	columns: 1 | typeof WIDE_COLUMNS,
): { placements: Placement[]; height: number } {
	const placements: Placement[] = [];
	let top = 0;
	for (const row of packRows(widgets, columns)) {
		let column = 0;
		for (const widget of row.widgets) {
			placements.push({
				id: widget.id,
				size: widget.size,
				top,
				height: row.height,
				left:
					columns === 1 || column === 0 ?
						"0px"
					:	`calc(${columnsWidth(column)} + ${column * GRID_GAP}px)`,
				width:
					columns === 1 ? "100%" : (
						`calc(${columnsWidth(widget.span)} + ${(widget.span - 1) * GRID_GAP}px)`
					),
				stretched: widget.stretched,
			});
			column += widget.span;
		}
		top += row.height + GRID_GAP;
	}
	return { placements, height: Math.max(0, top - GRID_GAP) };
}
