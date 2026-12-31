import { cn } from "@/lib/cn";
import { goalColor } from "@/lib/goals/labels";
import type { GoalColor } from "@/lib/goals/model";

export type GoalBarProps = {
	/** Progress against the target in tenths of a percent: 167 is 16.7%. */
	percentTenths: number;
	/** What an amount being typed would add, in tenths of a percent: a hatched part after the
	 * progress (BR-F06-26). */
	addedTenths?: number;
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
	addedTenths = 0,
	color,
	className,
}: Readonly<GoalBarProps>) {
	const filled = Math.min(Math.max(percentTenths, 0), 1000);
	const added = Math.min(Math.max(addedTenths, 0), 1000 - filled);
	const paint = goalColor(color);
	return (
		<div
			aria-hidden="true"
			className={cn(
				"bg-track flex h-2 w-full overflow-hidden rounded-full",
				className,
			)}
		>
			{filled > 0 && (
				<div
					data-part="fill"
					className={cn(
						"h-full min-w-0.75",
						added > 0 ? "rounded-l-full" : "rounded-full",
					)}
					style={{ width: `${filled / 10}%`, background: paint }}
				/>
			)}
			{added > 0 && (
				<div
					data-part="added"
					className="h-full min-w-0.75"
					style={{
						width: `${added / 10}%`,
						background: `repeating-linear-gradient(135deg, ${paint} 0 3px, transparent 3px 6px)`,
					}}
				/>
			)}
		</div>
	);
}
