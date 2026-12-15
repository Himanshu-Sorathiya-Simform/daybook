import { cn } from "@/lib/cn";

export type FigureTableRow = {
	key: string;
	/** The row's name, first column, which is its header for a screen reader. */
	head: string;
	/** The other columns, already written in the profile's formats. */
	cells: readonly string[];
};

export type FigureTableProps = {
	/** What the table lists, read by a screen reader and not shown. */
	caption: string;
	/** The column names, the first for the row names. */
	columns: readonly string[];
	rows: readonly FigureTableRow[];
	className?: string;
};

/**
 * The table behind a chart or a list of bars, "View as table" (D-117): a name column and
 * right-aligned figure columns, so the figures a picture shows can be read, copied and heard.
 * Markup only; the page decides when it replaces the picture. A table has nothing to press, so
 * the region around it takes focus: a box that scrolls it can then be scrolled with the keys
 * (WCAG 2.1.1).
 */
export function FigureTable({
	caption,
	columns,
	rows,
	className,
}: Readonly<FigureTableProps>) {
	return (
		<div
			role="region"
			aria-label={caption}
			tabIndex={0}
			className="focus-visible:focus-ring rounded-control outline-none"
		>
			<table
				className={cn("text-body figures w-full border-collapse", className)}
			>
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr className="border-line text-caption text-ink-2 border-b">
						{columns.map((column, index) => (
							<th
								key={column}
								scope="col"
								className={cn(
									"py-1 font-semibold",
									index === 0 ? "text-left" : "text-right",
								)}
							>
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.key}>
							<th
								scope="row"
								className="py-1.5 text-left [font-weight:inherit]"
							>
								{row.head}
							</th>
							{row.cells.map((cell, index) => (
								<td
									key={columns[index + 1]}
									className="py-1.5 text-right"
								>
									{cell}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
