"use client";

import { LineSkeleton } from "@/components/feedback/LineSkeleton";
import { Skeleton } from "@/components/feedback/Skeleton";
import { cn } from "@/lib/cn";
import { CATEGORY_ROW, CATEGORY_ROW_HEIGHT, CATEGORY_TOTAL } from "./CategoryBars";
import { CategoryTagSkeleton } from "./CategoryTagSkeleton";

export type CategoryBarsSkeletonProps = {
	/** How many bars to draw: 5, as golden October has, by default. */
	rows?: number;
	className?: string;
};

/** A fixed run of bar widths, as classes so Tailwind finds them: a long first bar and shorter
 * ones, as spending falls away. */
const BAR_WIDTHS = ["w-full", "w-1/3", "w-1/6", "w-[12%]", "w-[10%]"] as const;

/**
 * `CategoryBars` that have not loaded: each row on the bars' own grid with the tag, the bar,
 * the amount and the share where they will be, then the total row under its rule, all at the
 * real rows' height and from the same layout classes, so the bars take their place without
 * moving anything (section 6). Hidden from screen readers like every skeleton.
 */
export function CategoryBarsSkeleton({
	rows = BAR_WIDTHS.length,
	className,
}: Readonly<CategoryBarsSkeletonProps>) {
	return (
		<div
			aria-hidden="true"
			className={cn("flex flex-col gap-1.5", className)}
		>
			<ul className="flex flex-col gap-1.5">
				{Array.from({ length: rows }, (_, index) => (
					<li key={index}>
						<div className={cn(CATEGORY_ROW, CATEGORY_ROW_HEIGHT)}>
							<CategoryTagSkeleton />
							<Skeleton
								className={cn(
									"h-3 rounded-md",
									BAR_WIDTHS[index % BAR_WIDTHS.length],
								)}
							/>
							<LineSkeleton
								size="body"
								width="w-20"
								className="justify-end"
							/>
							<LineSkeleton
								size="caption"
								width="w-8"
								className="justify-end"
							/>
						</div>
					</li>
				))}
			</ul>
			<div className={cn(CATEGORY_ROW, CATEGORY_TOTAL)}>
				<LineSkeleton
					size="body"
					width="w-12"
				/>
				<span />
				<LineSkeleton
					size="body"
					width="w-20"
					className="justify-end"
				/>
				<LineSkeleton
					size="caption"
					width="w-8"
					className="justify-end"
				/>
			</div>
		</div>
	);
}
