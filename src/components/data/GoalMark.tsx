"use client";

import { GOAL_ICON_MARKS } from "@/components/data/goalIcons";
import { cn } from "@/lib/cn";
import { goalColor } from "@/lib/goals/labels";
import type { GoalColor, GoalIcon } from "@/lib/goals/model";

export type GoalMarkProps = {
	icon: GoalIcon;
	color: GoalColor;
	/** 28px in tight lists, 40px in a row, 48px in the panel. */
	size?: "sm" | "md" | "lg";
	className?: string;
};

const sizes = {
	sm: { box: "size-7 rounded-control", icon: "size-3.5" },
	md: { box: "size-10 rounded-chip", icon: "size-5" },
	lg: { box: "size-12 rounded-section", icon: "size-6" },
};

/** A Goal's icon on a light tint of its color. It is hidden from screen readers, because the
 * Goal's name is always beside it. */
export function GoalMark({
	icon,
	color,
	size = "md",
	className,
}: Readonly<GoalMarkProps>) {
	const Icon = GOAL_ICON_MARKS[icon];
	const paint = goalColor(color);
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 items-center justify-center",
				sizes[size].box,
				className,
			)}
			style={{
				color: paint,
				background: `color-mix(in oklab, ${paint} 15%, var(--page))`,
			}}
		>
			<Icon className={sizes[size].icon} />
		</span>
	);
}
