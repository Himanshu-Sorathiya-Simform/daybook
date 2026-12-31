"use client";

import {
	GridList as AriaGridList,
	GridListItem as AriaGridListItem,
} from "react-aria-components";

import { useElementWidth } from "@/hooks/useElementWidth";
import { cn } from "@/lib/cn";
import type { GoalItem } from "@/lib/goals/answers";
import { goalColor, type GoalFormats } from "@/lib/goals/labels";
import { pickedId, selectedIn } from "@/lib/selection";
import { type Axis, percentAt } from "../lib/axis";
import { LIST_TEXT, TIMELINE_KEY } from "../lib/messages";
import { timelineAxis, timelineRow, timelineTicks } from "../lib/timeline";

export type GoalTimelineProps = {
	/** The active Goals, in the page's order. */
	goals: readonly GoalItem[];
	formats: GoalFormats;
	selected: string | null;
	onSelect: (id: string | null) => void;
};

/** The names on the left, and the room of the axis beside them. */
const columnsClass = "grid grid-cols-[9.375rem_minmax(0,1fr)]";

/** The width the months are spaced for until the browser has measured it. */
const UNMEASURED = 480;

/** A line of text that starts at a place along the axis, or ends there when it `isBefore` it,
 * moved only as far as it needs to fit. */
function TextAt({
	at,
	isBefore = false,
	className,
	children,
}: Readonly<{
	at: number;
	isBefore?: boolean;
	className: string;
	children: string;
}>) {
	return (
		<span
			className={cn(
				"absolute inset-x-0 flex",
				isBefore && "flex-row-reverse",
				className,
			)}
		>
			<span
				className="min-w-0 shrink"
				style={{ flexBasis: percentAt(isBefore ? 1 - at : at) }}
			/>
			<span className="max-w-full shrink-0 truncate">{children}</span>
		</span>
	);
}

/** One Goal: its name and what is left, and its bar, dots, date and note along the axis. */
function Row({
	goal,
	axis,
	formats,
}: Readonly<{ goal: GoalItem; axis: Axis; formats: GoalFormats }>) {
	const { name, toGo, bar, dots, date, note } = timelineRow(goal, axis, formats);
	const color = goalColor(goal.color);
	return (
		<AriaGridListItem
			id={goal.id}
			textValue={name}
			className={`${columnsClass} border-line focus-visible:focus-ring hover:bg-soft selected:bg-accent-soft figures -mx-3 h-20.5 cursor-pointer items-center border-t px-3 transition-colors duration-(--dur-fast) ease-out outline-none`}
		>
			<span className="flex min-w-0 flex-col gap-0.5 pe-2.5">
				<span className="text-body text-ink truncate font-semibold">
					{goal.name}
				</span>{" "}
				<span className="text-caption text-ink-2">{toGo}</span>
			</span>{" "}
			<span className="relative block h-15">
				<span
					data-part="bar"
					className="absolute top-6 h-2 min-w-1 rounded-full"
					style={{
						left: percentAt(bar.from),
						width: percentAt(bar.to - bar.from),
						background: color,
					}}
				/>
				{dots && (
					<span
						data-part="dots"
						className="absolute top-6.5"
						style={{
							left: percentAt(bar.to),
							width: percentAt(dots.to - bar.to),
							borderTop: `3px dotted ${color}`,
						}}
					/>
				)}
				{dots && !dots.isOff && (
					<span
						data-part="reached"
						className="bg-page absolute top-5.5 size-3 -translate-x-1/2 rounded-full"
						style={{
							left: percentAt(dots.to),
							border: `2.5px solid ${color}`,
						}}
					/>
				)}
				{date && !date.isOff && (
					<span
						data-part="date"
						className="bg-ink absolute top-3.5 h-7 w-0.5 -translate-x-1/2"
						style={{ left: percentAt(date.at) }}
					/>
				)}
				{date && (
					<TextAt
						at={date.at}
						isBefore={date.isPast}
						className="text-axis text-ink -top-px font-semibold"
					>
						{date.text}
					</TextAt>
				)}{" "}
				<TextAt
					at={note.at}
					// Beside the line of today, not on it.
					className={cn(
						"text-caption text-ink-2 top-10.5",
						!dots && "ps-2",
					)}
				>
					{note.text}
				</TextAt>
			</span>
		</AriaGridListItem>
	);
}

/**
 * The active Goals on one line of months (BR-F06-37): for each, a bar while it has been saving,
 * dots to the month its pace reaches the target in, and a black mark at its date. A grid list
 * as the List is, so selecting and the arrows are the same in both. Its picture carries no
 * words of its own: the row's name says all of it.
 */
export function GoalTimeline({
	goals,
	formats,
	selected,
	onSelect,
}: Readonly<GoalTimelineProps>) {
	const [track, width] = useElementWidth<HTMLDivElement>();
	const axis = timelineAxis(goals, formats);
	const today = percentAt(axis.place(formats.today));
	return (
		<div className="flex flex-col">
			<div
				aria-hidden="true"
				className={columnsClass}
			>
				<div
					ref={track}
					className="text-axis text-ink-3 relative col-start-2 h-6.5"
				>
					{timelineTicks(axis, width ?? UNMEASURED, formats).map(
						({ month, at, label }) => (
							<span
								key={month}
								data-part="tick"
								className="absolute bottom-2 whitespace-nowrap"
								style={{ left: percentAt(at) }}
							>
								{label}
							</span>
						),
					)}
				</div>
			</div>
			<div className="relative">
				<AriaGridList
					aria-label={LIST_TEXT.active}
					selectionMode="single"
					selectedKeys={selectedIn(
						goals.map((goal) => goal.id),
						selected,
					)}
					onSelectionChange={(picked) => onSelect(pickedId(picked))}
					// Letters are the page's shortcuts (BR-F06-39).
					disallowTypeAhead
					className="flex flex-col outline-none"
				>
					{goals.map((goal) => (
						<Row
							key={goal.id}
							goal={goal}
							axis={axis}
							formats={formats}
						/>
					))}
				</AriaGridList>
				<div
					aria-hidden="true"
					className={`${columnsClass} pointer-events-none absolute inset-0`}
				>
					<div className="relative col-start-2">
						<span
							data-part="today"
							className="border-line-strong absolute inset-y-0 border-s-[1.5px]"
							style={{ left: today }}
						/>
					</div>
				</div>
			</div>
			<p className="border-line text-caption text-ink-3 flex flex-wrap gap-x-4.5 gap-y-1 border-t pt-2.5">
				{TIMELINE_KEY.map((line) => (
					<span key={line}>{line}</span>
				))}
			</p>
		</div>
	);
}
