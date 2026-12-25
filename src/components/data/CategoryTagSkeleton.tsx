"use client";

import { Skeleton } from "@/components/feedback/Skeleton";
import { cn } from "@/lib/cn";

export type CategoryTagSkeletonProps = {
	/** The name's bar, as a Tailwind class: about as long as the category it stands for. */
	width?: string;
	className?: string;
};

/**
 * A category tag that has not loaded (`CategoryTag`'s label form): the icon's square at its 18 px
 * and the name's bar, on a line of the tag's own text size, so the tag takes its place without
 * moving anything (section 6). Hidden from screen readers like every skeleton.
 */
export function CategoryTagSkeleton({
	width = "w-24",
	className,
}: Readonly<CategoryTagSkeletonProps>) {
	return (
		<span
			aria-hidden="true"
			className={cn("text-body flex h-lh items-center gap-2", className)}
		>
			<Skeleton className="size-4.5 shrink-0 rounded-md" />
			<Skeleton className={cn("h-[0.7em]", width)} />
		</span>
	);
}
