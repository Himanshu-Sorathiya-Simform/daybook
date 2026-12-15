"use client";

import { type KeyboardEvent, type Ref, useImperativeHandle, useRef } from "react";

import { cn } from "@/lib/cn";

export type DayStripHandle = {
	/** Puts focus on a day's bar. */
	focus: (day: number) => void;
};

export type DayStripProps = {
	/** Out for each day of the month in minor units, the 1st first; negative on a refund day. */
	days: readonly number[];
	/** The day of the month that is today, in the current month only: later days are not
	 * buttons, and the baseline after today is faint, since nothing can be recorded on them
	 * yet (D-643). */
	today?: number | undefined;
	/** The selected day, or `null`. */
	selected?: number | null;
	/** The scale cap in minor units (BR-F08-30): days above it are cut and labelled. `null`
	 * scales to the largest day. */
	cap?: number | null;
	/** The group's accessible name. */
	label: string;
	/** A day's button name, "9 Oct: −₹1,500.00" or "9 Oct: nothing" (BR-F08-30). */
	dayName: (day: number, outMinor: number) => string;
	/** The label of a cut day, its Out. */
	cutLabel: (outMinor: number) => string;
	/** A day's button was pressed, or an arrow moved the selection to a neighbor. */
	onSelect: (day: number) => void;
	/** Escape was pressed while a day is selected. */
	onEscape?: () => void;
	ref?: Ref<DayStripHandle>;
	className?: string;
};

/** The label row above the bars, the bars, the gap, the refunds below and the axis row, in
 * pixels: the baseline sits under the bars. */
const LABEL_H = 15;
const BARS_H = 64;
const BASELINE_AT = LABEL_H + BARS_H;
/** The refunds row below the line, and the axis row under it. */
const REFUNDS_H = 18;
const AXIS_H = 14;
/** The strip's whole height in pixels: a loading skeleton reserves exactly this much. */
export const STRIP_HEIGHT = BASELINE_AT + 1.5 + REFUNDS_H + AXIS_H;
/** The days that carry a number under the strip, and under the Pace chart (BR-F08-29). */
export const AXIS_DAYS: ReadonlySet<number> = new Set([1, 8, 15, 22, 29]);

/**
 * A month's daily spending (BR-F08-30): one bar for each day, Out above a line and refunds
 * below it in the negative colour. A day above `cap` is cut with a gap in the section's colour
 * and labelled with its figure, so one large day does not flatten the rest. Each day up to
 * today is a button, in one tab stop: Left, Right, Home and End move along the days, and while
 * a day is selected they move the selection with them; Escape reports `onEscape`. The strip
 * is drawn in CSS, not ECharts (BR-F08-06).
 */
export function DayStrip({
	days,
	today,
	selected = null,
	cap = null,
	label,
	dayName,
	cutLabel,
	onSelect,
	onEscape,
	ref,
	className,
}: Readonly<DayStripProps>) {
	const root = useRef<HTMLDivElement>(null);
	const count = days.length;
	const last = Math.min(today ?? count, count);
	const scale = cap ?? Math.max(1, ...days.filter((out) => out > 0));
	const refundScale = Math.max(
		1,
		...days.filter((out) => out < 0).map((out) => -out),
	);
	// One tab stop: the selected day, else the last one that can be chosen.
	const tabbable = selected ?? last;

	const focus = (day: number) => {
		root.current
			?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)
			?.focus();
	};
	useImperativeHandle(ref, () => ({ focus }));

	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "Escape") {
			if (selected !== null) {
				event.stopPropagation();
				onEscape?.();
			}
			return;
		}
		const from = Number((event.target as HTMLElement).dataset["day"]);
		if (!Number.isInteger(from)) return;
		const target = {
			ArrowLeft: Math.max(1, from - 1),
			ArrowRight: Math.min(last, from + 1),
			Home: 1,
			End: last,
		}[event.key];
		if (target === undefined) return;
		event.preventDefault();
		focus(target);
		if (selected !== null && target !== selected) onSelect(target);
	};

	return (
		<div className={cn("relative", className)}>
			<div
				aria-hidden="true"
				style={{
					top: BASELINE_AT,
					width: today === undefined ? "100%" : `${(last / count) * 100}%`,
				}}
				className="bg-ink absolute left-0 h-[1.5px]"
			/>
			{today !== undefined && last < count && (
				<div
					aria-hidden="true"
					style={{ top: BASELINE_AT, left: `${(last / count) * 100}%` }}
					className="bg-line absolute right-0 h-[1.5px]"
				/>
			)}
			{/* The group carries the arrow keys of its buttons. */}
			<div
				ref={root}
				role="group"
				aria-label={label}
				onKeyDown={onKeyDown}
				style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
				className="relative grid gap-1"
			>
				{days.map((out, index) => {
					const day = index + 1;
					const isCut = out > scale;
					const up =
						out > 0 ?
							Math.max(5, (Math.min(out, scale) / scale) * 100)
						:	0;
					// The largest refund is the scale, so no refund exceeds the whole space.
					const down = out < 0 ? (-out / refundScale) * 100 : 0;
					const isSelected = day === selected;
					const content = (
						<>
							<span
								aria-hidden="true"
								className="relative block h-3.75"
							>
								{isCut && (
									<span
										// Drawn from the attribute, so it is no text of the day's button: the
										// button is named by its label, which must hold the visible words (WCAG
										// 2.5.3), and this is decoration.
										data-label={cutLabel(out)}
										className={cn(
											"text-small text-ink-2 figures absolute whitespace-nowrap before:content-[attr(data-label)]",
											day > count / 2 ? "right-0" : "left-0",
										)}
									/>
								)}
							</span>
							<span
								aria-hidden="true"
								className="relative flex h-16 items-end"
							>
								<span
									data-part="bar"
									style={{ height: `${up}%` }}
									className={cn(
										"relative w-full rounded-t-[3px]",
										isSelected ? "bg-accent" : "bg-bar",
									)}
								>
									{isCut && (
										<span
											data-part="cut"
											className="bg-section absolute top-2.25 -right-0.5 -left-0.5 h-1"
										/>
									)}
								</span>
							</span>
							<span
								aria-hidden="true"
								className="block h-[1.5px]"
							/>
							<span
								aria-hidden="true"
								className="block h-4.5"
							>
								<span
									data-part="refund"
									style={{ height: `${down}%` }}
									className="bg-neg block w-full rounded-b-[3px]"
								/>
							</span>
							<span
								aria-hidden="true"
								data-label={AXIS_DAYS.has(day) ? String(day) : ""}
								className="text-axis text-ink-3 block h-3.5 before:content-[attr(data-label)]"
							/>
						</>
					);
					if (day > last) {
						return (
							<div
								key={day}
								data-part="later"
								aria-hidden="true"
								className="flex min-w-0 flex-col"
							>
								{content}
							</div>
						);
					}
					return (
						<button
							key={day}
							type="button"
							data-day={day}
							tabIndex={day === tabbable ? 0 : -1}
							aria-pressed={isSelected}
							aria-label={dayName(day, out)}
							onClick={() => onSelect(day)}
							className="focus-visible:focus-ring flex min-w-0 cursor-pointer flex-col rounded-[3px] outline-none"
						>
							{content}
						</button>
					);
				})}
			</div>
		</div>
	);
}
