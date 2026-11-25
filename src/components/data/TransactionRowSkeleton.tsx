"use client";

import { Skeleton } from "@/components/feedback/Skeleton";
import { cn } from "@/lib/cn";

export type TransactionRowSkeletonProps = {
	/** The density of the row it stands for: `compact` is 46px tall instead of 54px, with the
	 * smaller avatar, as `TransactionRow` draws them. */
	density?: "comfortable" | "compact";
	className?: string;
};

/**
 * A Transaction row that has not loaded: the avatar's circle, the title and subtitle lines and
 * the amount, at exactly the height and the avatar size of `TransactionRow`, so the row takes
 * its place without moving anything (section 6). Hidden from screen readers like every
 * skeleton; the part around it says it is busy.
 */
export function TransactionRowSkeleton({
	density = "comfortable",
	className,
}: Readonly<TransactionRowSkeletonProps>) {
	const compact = density === "compact";
	return (
		<div
			data-density={density}
			className={cn(
				"flex min-w-0 items-center gap-3.5",
				compact ? "h-11.5" : "h-13.5",
				className,
			)}
		>
			<Skeleton
				className={cn(
					"shrink-0 rounded-full",
					compact ? "size-7" : "size-9",
				)}
			/>
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				<Skeleton className="h-3 w-2/5" />
				<Skeleton className="h-2.5 w-1/4" />
			</div>
			<Skeleton className="h-3.5 w-22 shrink-0" />
		</div>
	);
}
