import { cn } from "@/lib/cn";
import { goalColor } from "@/lib/goals/labels";
import type { GoalColor } from "@/lib/goals/model";

export type GoalBarProps = {
	/** Progress against the target in tenths of a percent: 167 is 16.7%. */
	percentTenths: number;
	color: GoalColor;
	className?: string;
};

/**
 * A Goal's progress bar, full at the target and no further (BR-F06-18). Any progress above
 * zero shows at least a sliver, so a Goal with money in it never looks empty. It carries no
 * words, so it is hidden from screen readers: the percent beside it says the same.
 */
export function GoalBar({
	percentTenths,
	color,
	className,
}: Readonly<GoalBarProps>) {
	const filled = Math.min(Math.max(percentTenths, 0), 1000);
	return (
		<div
			aria-hidden="true"
			className={cn(
				"bg-track h-2 w-full overflow-hidden rounded-full",
				className,
			)}
		>
			{filled > 0 && (
				<div
					data-part="fill"
					className="h-full min-w-0.75 rounded-full"
					style={{
						width: `${filled / 10}%`,
						background: goalColor(color),
					}}
				/>
			)}
		</div>
	);
}
