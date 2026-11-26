import { STRIP_HEIGHT } from "@/components/data/DayStrip";
import { LineSkeleton } from "@/components/feedback/LineSkeleton";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Section } from "@/components/surfaces/Section";
import { cn } from "@/lib/cn";
import { PAGE_TEXT } from "../lib/messages";
import {
	FIGURES_GRID,
	SAVINGS_COLUMN,
	SPLIT_COLUMN,
	SUMMARY_FRAME,
} from "./summaryLayout";

/** The day strip's days, so its skeleton draws as many columns as a month has. */
const STRIP_DAYS = 31;
/** A fixed run of bar heights, as classes so Tailwind finds them, so the strip's skeleton reads
 * as bars and never changes between renders. */
const BAR_HEIGHTS = [
	"h-[60%]",
	"h-[6%]",
	"h-[6%]",
	"h-[25%]",
	"h-[10%]",
	"h-[6%]",
	"h-[35%]",
	"h-[6%]",
	"h-[15%]",
	"h-[6%]",
	"h-[20%]",
	"h-[12%]",
	"h-[6%]",
	"h-[28%]",
	"h-[6%]",
] as const;

/**
 * The page while a month's figures load (section 6): a skeleton of the month summary drawn
 * piece for piece like the real one, on the same grid (`summaryLayout`) and with lines of the
 * real text sizes, so nothing moves when the figures arrive. Left: "Spent in" with the Strip
 * view control, the figure, its comparison, the day strip and its hint. Right: Income, Net
 * savings and Savings rate, where net savings went, and the Budgets line.
 */
export function DashboardSkeleton() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label={PAGE_TEXT.loading}
			className="flex flex-col gap-4"
		>
			<Section className={SUMMARY_FRAME}>
				<div data-part="spending">
					<div className="flex items-center gap-2">
						<LineSkeleton
							size="body-lg"
							width="w-44"
						/>
						<span className="flex-1" />
						<Skeleton className="rounded-control h-7.5 w-30" />
					</div>
					<div className="mt-1.5">
						<LineSkeleton
							size="readout"
							width="w-72"
						/>
					</div>
					<LineSkeleton
						size="body-lg"
						width="w-64"
						className="mt-1.5"
					/>
					<div
						data-part="strip"
						aria-hidden="true"
						style={{
							gridTemplateColumns: `repeat(${STRIP_DAYS}, minmax(0, 1fr))`,
							height: STRIP_HEIGHT,
						}}
						className="mt-5.5 grid items-end gap-1 pb-4.5"
					>
						{Array.from({ length: STRIP_DAYS }, (_, index) => (
							<Skeleton
								key={index}
								className={cn(
									"w-full rounded-b-none",
									BAR_HEIGHTS[index % BAR_HEIGHTS.length],
								)}
							/>
						))}
					</div>
					<LineSkeleton
						size="caption"
						width="w-3/4"
						className="mt-1.5"
					/>
				</div>
				<div
					data-part="savings"
					className={SAVINGS_COLUMN}
				>
					<div className={FIGURES_GRID}>
						{["w-16", "w-24", "w-20"].map((label) => (
							<div
								key={label}
								data-part="figure"
							>
								<LineSkeleton
									size="label"
									width={label}
								/>
								<LineSkeleton
									size="figure"
									width="w-28"
									className="mt-0.75"
								/>
								<LineSkeleton
									size="caption"
									width="w-32"
								/>
							</div>
						))}
					</div>
					<div
						data-part="split"
						className={SPLIT_COLUMN}
					>
						<LineSkeleton
							size="label"
							width="w-40"
						/>
						<div className="flex h-2.5 gap-0.75">
							<Skeleton className="h-full w-[18%] rounded-[5px]" />
							<Skeleton className="h-full w-auto flex-1 rounded-[5px]" />
						</div>
						<div className="flex gap-2">
							<LineSkeleton
								size="label"
								width="w-28"
							/>
							<span className="flex-1" />
							<LineSkeleton
								size="label"
								width="w-32"
							/>
						</div>
					</div>
					<div
						data-part="budgets"
						className="flex items-baseline gap-2.5"
					>
						<LineSkeleton
							size="label"
							width="w-32"
						/>
						<LineSkeleton
							size="body"
							width="w-40"
						/>
					</div>
				</div>
			</Section>
		</div>
	);
}
