import type { ChartProps } from "@/components/charts/Chart";

/** Stands in for `Chart` in the page tests, which have no canvas: a labelled box that carries
 * what it was asked to draw, for the tests to read. A chart given `onSelect` also gets a button
 * for each mark, named "mark <series> <datum>", for the tests to press. */
export function Chart({ option, label, height, onSelect }: Readonly<ChartProps>) {
	const series = (option as { series?: { data: unknown[] }[] }).series ?? [];
	return (
		<>
			<div
				data-testid="chart"
				role="img"
				aria-label={label}
				data-height={height}
				data-option={JSON.stringify(option)}
			/>
			{onSelect
				&& series.flatMap((each, seriesIndex) =>
					each.data.map((_, dataIndex) => (
						<button
							key={`${seriesIndex}-${dataIndex}`}
							type="button"
							aria-label={`mark ${seriesIndex} ${dataIndex}`}
							onClick={() => onSelect({ seriesIndex, dataIndex })}
						/>
					)),
				)}
		</>
	);
}
