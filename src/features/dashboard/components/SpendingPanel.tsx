"use client";

import { useRef, useState } from "react";

import { DayStrip, type DayStripHandle } from "@/components/data/DayStrip";
import { Segmented } from "@/components/forms/Segmented";
import { useOutsidePress } from "@/hooks/useOutsidePress";
import { Money } from "@/components/data/Money";
import { cn } from "@/lib/cn";
import { shiftMonth } from "@/lib/budgets/months";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { spendingComparison, stripCap, stripHint } from "@/lib/dashboard/figures";
import { formatDayMonth, formatMonth, monthLabel } from "@/lib/date-format";
import { formatMoney, moneyParts } from "@/lib/money";
import type { PageLocale } from "@/lib/profile";
import { dayBarName, linkedFigure, PAGE_TEXT, spentIn } from "../lib/messages";
import {
	dayDate,
	dayOuts,
	spentHref,
	type StripView,
	todayOfMonth,
} from "../lib/summary";
import { DayPopover } from "./DayPopover";
import { PaceChart } from "./PaceChart";
import { FigureLink } from "./FigureLink";

export type SpendingPanelProps = {
	data: DashboardAnswer;
	locale: PageLocale;
	/** Daily or Pace, held by the page so it stays when the month changes (D-651). */
	view: StripView;
	onViewChange: (view: StripView) => void;
};

/**
 * The summary's left half (BR-F08-07, BR-F08-30): "Spent in" the month as the large figure,
 * which opens the month's spending in Transactions; the comparison with the month before; the
 * day strip; and, under it, the hint while no day is selected or the day popover for the
 * selected one. A day shows only until the month changes: the page remounts the summary for
 * each month, so a selection never carries over (D-643).
 */
export function SpendingPanel({
	data,
	locale,
	view,
	onViewChange,
}: Readonly<SpendingPanelProps>) {
	const { month, spending, daily } = data;
	const { currency, numberLocale } = locale;
	const [selected, setSelected] = useState<number | null>(null);
	const strip = useRef<DayStripHandle>(null);
	const wrapper = useRef<HTMLDivElement>(null);
	const outs = dayOuts(daily, month);
	const today = todayOfMonth(data.partial, locale.today);
	// The last day a Transaction can be recorded on: today in the current month.
	const last = today ?? outs.length;
	const label = monthLabel(formatMonth(month, locale), data.partial);
	const amount = formatMoney(spending.outMinor, currency, numberLocale);

	const select = (day: number) => setSelected((now) => (now === day ? null : day));
	// A press anywhere but the strip and its popover closes the popover, and leaves focus where
	// the press put it (D-648).
	useOutsidePress(wrapper, () => setSelected(null), selected !== null);
	const close = () => {
		const day = selected;
		setSelected(null);
		if (day !== null) strip.current?.focus(day);
	};

	return (
		<div>
			<div className="flex items-center gap-2">
				<div className="text-body-lg text-ink-2 font-medium">
					{spentIn(label)}
				</div>
				<span className="flex-1" />
				<Segmented
					label={PAGE_TEXT.stripView}
					size="sm"
					options={[
						{ value: "daily", label: PAGE_TEXT.daily },
						{ value: "pace", label: PAGE_TEXT.pace },
					]}
					value={view}
					onChange={(next) => {
						// Switching view closes the popover (D-643).
						setSelected(null);
						onViewChange(next === "pace" ? "pace" : "daily");
					}}
				/>
			</div>
			<div className="mt-1.5">
				<FigureLink
					href={spentHref(month, currency)}
					label={linkedFigure(amount)}
				>
					<Money
						minor={spending.outMinor}
						currency={currency}
						numberLocale={numberLocale}
						variant="readout"
						tone="neutral"
					/>
				</FigureLink>
			</div>
			<div className="text-body-lg text-ink-2 mt-1.5">
				{spendingComparison(spending, shiftMonth(month, -1), locale)}
			</div>
			{view === "pace" ?
				<PaceChart
					data={data}
					locale={locale}
				/>
			:	<>
					{/* The popover floats against this wrapper, under the strip (D-648). */}
					<div
						ref={wrapper}
						className="relative mt-5.5"
					>
						<DayStrip
							ref={strip}
							days={outs}
							today={today}
							selected={selected}
							cap={stripCap(outs)}
							label={PAGE_TEXT.stripLabel}
							dayName={(day, out) =>
								dayBarName(
									formatDayMonth(dayDate(month, day), locale),
									out === 0 ? null : (
										formatMoney(out, currency, numberLocale)
									),
								)
							}
							cutLabel={(out) =>
								moneyParts(out, currency, numberLocale).integer
							}
							onSelect={select}
							onEscape={close}
						/>
						{selected !== null && (
							<DayPopover
								date={dayDate(month, selected)}
								locale={locale}
								canPrev={selected > 1}
								canNext={selected < last}
								onMove={(delta) => setSelected(selected + delta)}
								onClose={close}
							/>
						)}
					</div>
					{/* The hint keeps its line while a day is selected, under the floating popover, so
			    opening a day never moves the page (D-648). */}
					<p
						aria-hidden={selected !== null ? true : undefined}
						className={cn(
							"text-caption text-ink-3 mt-1.5",
							selected !== null && "invisible",
						)}
					>
						{stripHint(daily, month, locale)}
					</p>
				</>
			}
		</div>
	);
}
