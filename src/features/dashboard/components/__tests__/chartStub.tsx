import type { ChartProps } from "@/components/charts/Chart";

/** Stands in for `Chart` in the page tests, which have no canvas: a labelled box that carries
 * what it was asked to draw, for the tests to read. */
export function Chart({ option, label, height }: Readonly<ChartProps>) {
	return (
		<div
			data-testid="chart"
			role="img"
			aria-label={label}
			data-height={height}
			data-option={JSON.stringify(option)}
		/>
	);
}
