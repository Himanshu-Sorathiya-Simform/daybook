import { Button } from "@/components/actions/Button";
import { Money } from "@/components/data/Money";
import { Section } from "@/components/surfaces/Section";
import { moneyOf } from "@/lib/budgets/labels";
import type { GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { SUMMARY_TEXT } from "../lib/messages";
import { canShareOut } from "../lib/share";
import { inGoalsPercent, savedLine } from "../lib/summary";

export type GoalsSummaryProps = {
	list: GoalList;
	formats: GoalFormats;
	/** Opens Share out. */
	onShareOut: () => void;
};

/** Everything saved, as its part in Goals and its unallocated part; an empty track when nothing
 * is saved. It carries no words: the figures under it say the same. */
function SplitBar({
	percent,
	hasRest,
}: Readonly<{ percent: number; hasRest: boolean }>) {
	return (
		<div
			aria-hidden="true"
			className="bg-track flex h-2.5 w-full gap-0.75 overflow-hidden rounded-full"
		>
			{percent > 0 && (
				<div
					data-part="goals"
					className="bg-accent min-w-0.75 rounded-full"
					style={{ width: `${percent}%` }}
				/>
			)}
			{hasRest && (
				<div
					data-part="unallocated"
					className="bg-bar/35 flex-1 rounded-full"
				/>
			)}
		</div>
	);
}

/**
 * The summary (BR-F06-22): what is saved in Goals with what is left and what went in lately;
 * beside it, below it when the space is narrow, everything saved, split between Goals and
 * unallocated, with "Share it out" while a Goal still needs money (BR-F06-26). A negative
 * unallocated figure says that more is set aside than was saved instead.
 */
export function GoalsSummary({
	list,
	formats,
	onShareOut,
}: Readonly<GoalsSummaryProps>) {
	const { summary } = list;
	const unallocated = summary.unallocatedAllTimeMinor;
	const { currency, numberLocale } = formats;
	return (
		<Section className="@container px-6 py-5.5 max-md:p-4.5">
			<div className="grid grid-cols-1 gap-4.5 @2xl:grid-cols-[minmax(0,1fr)_minmax(15rem,1.1fr)] @2xl:gap-8">
				<div className="flex min-w-0 flex-col gap-1.5">
					<span className="text-label text-ink-2">
						{SUMMARY_TEXT.saved}
					</span>
					<Money
						minor={summary.savedMinor}
						currency={currency}
						numberLocale={numberLocale}
						variant="readout"
						tone="neutral"
					/>
					<p className="text-body text-ink-2 figures">
						{savedLine(list, formats)}
					</p>
				</div>
				<div className="border-line figures flex min-w-0 flex-col gap-2 border-t pt-4 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-6">
					<p className="text-label flex flex-wrap items-baseline gap-x-2">
						<span className="text-ink flex-1 font-medium">
							{SUMMARY_TEXT.everything}
						</span>
						<span className="text-ink-2">
							{moneyOf(summary.netSavingsAllTimeMinor, formats)}
						</span>
					</p>
					<SplitBar
						percent={inGoalsPercent(summary)}
						hasRest={unallocated > 0}
					/>
					<p className="text-label text-ink flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
						<span>
							<span className="text-ink-2">
								{SUMMARY_TEXT.inGoals}
							</span>{" "}
							{moneyOf(summary.savedMinor, formats)}
						</span>
						<span>
							<span className="text-ink-2">
								{SUMMARY_TEXT.unallocated}
							</span>{" "}
							<Money
								minor={unallocated}
								currency={currency}
								numberLocale={numberLocale}
								className="font-semibold"
							/>
						</span>
					</p>
					{unallocated < 0 && (
						<p className="text-caption text-ink-2">
							{SUMMARY_TEXT.overAllocated}
						</p>
					)}
					{canShareOut(list) && (
						<Button
							variant="secondary"
							className="mt-1 justify-center self-start max-md:w-full"
							onPress={onShareOut}
						>
							{SUMMARY_TEXT.shareOut}
						</Button>
					)}
				</div>
			</div>
		</Section>
	);
}
