import type { GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { PANEL_TEXT } from "../lib/messages";
import { overviewRows } from "../lib/overview";

export type GoalOverviewProps = { list: GoalList; formats: GoalFormats };

/** The docked panel with nothing selected (BR-F06-23): what the Goals need, get and could get
 * each month, the box "How Goals work", and the hint. */
export function GoalOverview({ list, formats }: Readonly<GoalOverviewProps>) {
	return (
		<div className="flex flex-col gap-5">
			<div>
				<h2 className="text-heading text-ink">{PANEL_TEXT.overviewTitle}</h2>
				<p className="text-label text-ink-2">
					{PANEL_TEXT.overviewSubtitle}
				</p>
			</div>
			<ul
				aria-label={PANEL_TEXT.overviewSubtitle}
				className="border-line figures border-t"
			>
				{overviewRows(list, formats).map((row) => (
					<li
						key={row.label}
						className="border-line flex flex-col gap-0.5 border-b py-2.5"
					>
						<span className="flex flex-wrap items-baseline justify-between gap-x-3">
							<span className="text-label text-ink-2">
								{row.label}
							</span>
							<span className="text-body text-ink font-semibold">
								{row.amount}
							</span>
						</span>
						<span className="text-caption text-ink-3 wrap-anywhere">
							{row.note}
						</span>
					</li>
				))}
			</ul>
			<section
				aria-label={PANEL_TEXT.howTitle}
				className="bg-soft rounded-control text-body text-ink-2 flex flex-col gap-1.5 px-3.5 py-3"
			>
				<h3 className="text-ink font-semibold">{PANEL_TEXT.howTitle}</h3>
				{PANEL_TEXT.how.map((line) => (
					<p key={line}>{line}</p>
				))}
			</section>
			<p className="text-caption text-ink-3">{PANEL_TEXT.selectHint}</p>
		</div>
	);
}
