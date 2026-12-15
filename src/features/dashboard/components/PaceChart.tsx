"use client";

import { Chart } from "@/components/charts/Chart";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import type { PageLocale } from "@/lib/profile";
import { PACE_HEIGHT, paceView } from "../lib/pace";

export type PaceChartProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * The Pace view of the summary's left half (BR-F08-29, BR-F08-31): the running total of the
 * month as a solid line to N against the month before as a dashed one, a legend naming both,
 * and the sentence that says the same in words: "By day 31 you had spent ₹31,168.00, ₹3,119.00
 * more than by the same day in September." The chart's label for a screen reader is the figures
 * of the dot. The legend is drawn in HTML, in the same palette roles as the lines.
 */
export function PaceChart({ data, locale }: Readonly<PaceChartProps>) {
	const view = paceView(data, locale.today, locale);
	return (
		<div className="mt-4.5">
			<Chart
				option={view.option}
				label={view.label}
				height={PACE_HEIGHT}
			/>
			<div className="text-caption text-ink-2 mt-1 flex gap-4">
				<span>
					<span
						aria-hidden="true"
						data-part="current-key"
						className="bg-accent mr-1.5 inline-block h-[2.5px] w-4 align-middle"
					/>
					{view.names.current}
				</span>
				<span>
					<span
						aria-hidden="true"
						data-part="previous-key"
						className="border-bar mr-1.5 inline-block w-4 border-t-2 border-dashed align-middle"
					/>
					{view.names.previous}
				</span>
			</div>
			<p className="text-label text-ink mt-1.5 font-normal">{view.sentence}</p>
		</div>
	);
}
