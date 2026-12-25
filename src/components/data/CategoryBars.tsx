"use client";

import { Link as AriaLink } from "react-aria-components";

import { CategoryTag } from "@/components/data/CategoryTag";
import { Money } from "@/components/data/Money";
import { categoryColor, type CategoryKey } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { CurrencyCode } from "@/lib/currency";
import { formatPercent } from "@/lib/money";

export type CategoryBarItem = {
	category: CategoryKey;
	/** The category's spending in minor units; negative when refunds exceeded it (TXN-7). */
	minor: number;
	/** Where selecting the bar goes, for example the month's Transactions in that category. */
	href?: string;
	/** What a screen reader reads for the link, when the figures alone say too little. */
	label?: string;
};

export type CategoryBarsProps = {
	items: readonly CategoryBarItem[];
	currency: CurrencyCode;
	numberLocale: string;
	/** The total row's name. */
	totalLabel: string;
	/** Shown under the bars when a category is below zero, for example "Refunds exceeded
	 * spending" (D-185). */
	negativeNote: string;
	className?: string;
};

/** A bar never shrinks below this share of the track, so a small amount is still seen. */
const MIN_SHARE = 2;

/** A row's height, and the total row's frame, shared with the loading skeleton. */
export const CATEGORY_ROW_HEIGHT = "h-9.5";
export const CATEGORY_TOTAL = "border-line-strong text-body mt-1 border-t pt-3";

/** The columns of a row and of the total row: the category, the bar, the amount and the share
 * of the spending. */
export const CATEGORY_ROW =
	"grid grid-cols-[minmax(0,8.75rem)_minmax(1.5rem,1fr)_auto_minmax(0,3rem)] items-center gap-3.5";

/**
 * Spending by category as labelled horizontal bars with a total row (BR-F08-11): each bar is as
 * long as its share of the largest amount, in the category's fixed colour (CAT-4), with the
 * amount and its share of the month's spending. A category below zero is drawn at zero with its
 * amount in the negative colour and the note under the bars, since a refund does not make a
 * bar shorter than nothing (D-185). A row with an `href` is a link. Drawn in HTML, not ECharts.
 */
export function CategoryBars({
	items,
	currency,
	numberLocale,
	totalLabel,
	negativeNote,
	className,
}: Readonly<CategoryBarsProps>) {
	const spending = items.reduce((sum, item) => sum + Math.max(0, item.minor), 0);
	const net = items.reduce((sum, item) => sum + item.minor, 0);
	const largest = Math.max(1, ...items.map((item) => item.minor));
	const share = (minor: number) =>
		formatPercent(Math.max(0, minor), spending, numberLocale);

	return (
		<div className={cn("flex flex-col gap-1.5", className)}>
			<ul className="flex flex-col gap-1.5">
				{items.map((item) => {
					const width =
						item.minor > 0 ?
							Math.max(MIN_SHARE, (item.minor / largest) * 100)
						:	0;
					const labelProps =
						item.label ? { "aria-label": item.label } : {};
					const content = (
						<>
							<span className="min-w-0 overflow-hidden">
								<CategoryTag category={item.category} />
							</span>
							<span
								aria-hidden="true"
								data-part="bar"
								className="block h-3 rounded-md"
								// A bar's length and colour are worked out at run time.
								style={{
									width: `${width}%`,
									background: categoryColor(item.category),
								}}
							/>
							<Money
								minor={item.minor}
								currency={currency}
								numberLocale={numberLocale}
								className="text-body text-right font-semibold"
							/>
							<span className="text-caption text-ink-3 figures text-right">
								{share(item.minor)}
							</span>
						</>
					);
					return (
						<li key={item.category}>
							{item.href ?
								<AriaLink
									href={item.href}
									{...labelProps}
									className={cn(
										CATEGORY_ROW,
										CATEGORY_ROW_HEIGHT,
										"rounded-control focus-visible:focus-ring hover:bg-soft text-ink -mx-2 cursor-pointer px-2 font-normal no-underline outline-none hover:no-underline",
									)}
								>
									{content}
								</AriaLink>
							:	<div className={cn(CATEGORY_ROW, CATEGORY_ROW_HEIGHT)}>
									{content}
								</div>
							}
						</li>
					);
				})}
			</ul>
			<div className={cn(CATEGORY_ROW, CATEGORY_TOTAL, "font-bold")}>
				<span>{totalLabel}</span>
				<span />
				<Money
					minor={net}
					currency={currency}
					numberLocale={numberLocale}
					className="text-right"
				/>
				<span className="text-caption text-ink-3 figures text-right font-normal">
					{spending > 0 ? "100%" : "—"}
				</span>
			</div>
			{items.some((item) => item.minor < 0) && (
				<p className="text-caption text-ink-2">{negativeNote}</p>
			)}
		</div>
	);
}
