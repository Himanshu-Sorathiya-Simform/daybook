"use client";

import { useId, useState } from "react";

import { Button } from "@/components/actions/Button";
import { FigureTable } from "@/components/data/FigureTable";
import { RetryLine } from "@/components/feedback/RetryLine";
import type { GoalItem } from "@/lib/goals/answers";
import { goalColor, type GoalFormats } from "@/lib/goals/labels";
import type { Transaction } from "@/lib/transactions/model";
import { percentAt } from "../lib/axis";
import { CHART_TEXT } from "../lib/messages";
import {
	chartKey,
	chartLabel,
	chartTitle,
	type Point,
	progressPath,
	progressRows,
} from "../lib/path";

export type ProgressChartProps = {
	goal: GoalItem;
	/** Every Transaction of the Goal, or `undefined` while they load. */
	rows: readonly Transaction[] | undefined;
	/** Whether they could not be read. */
	failed: boolean;
	onRetry: () => void;
	formats: GoalFormats;
};

const plotClass = "h-33 w-full";
const axisClass = "text-axis text-ink-3 relative h-3.5";

/** Where "Today" fits between the names of the axis' two ends, in the narrowest panel. */
const TODAY_FITS = { from: 0.25, to: 0.68 };

/** The solid line in the units of its own box, 1000 by 1000: level until a change, then
 * straight to the new amount. */
function stepsPath(zero: number, points: readonly Point[]): string {
	const unit = (share: number) => Math.round(share * 10_000) / 10;
	return [
		`M0 ${unit(zero)}`,
		...points.map(({ x, y }) => `H${unit(x)} V${unit(y)}`),
	].join(" ");
}

const ends = (from: Point, to: Point) => ({
	x1: percentAt(from.x),
	y1: percentAt(from.y),
	x2: percentAt(to.x),
	y2: percentAt(to.y),
});

/** The picture, placed in shares of its box, so it needs no measured width. */
function Plot({
	goal,
	rows,
	label,
	formats,
}: Readonly<{
	goal: GoalItem;
	rows: readonly Transaction[];
	label: string;
	formats: GoalFormats;
}>) {
	const path = progressPath(goal, rows, formats);
	const { now, takes, pace, target, zero, top } = path;
	const stroke = goalColor(goal.color);
	const level = (y: number) => ends({ x: 0, y }, { x: 1, y });
	return (
		<div>
			<svg
				role="img"
				aria-label={label}
				className={`${plotClass} overflow-visible`}
			>
				<line
					{...level(top)}
					className="stroke-line"
				/>
				<line
					{...level(zero)}
					className="stroke-line-strong"
				/>
				{path.hasAhead && (
					<line
						data-part="today"
						{...ends({ x: now.x, y: top }, { x: now.x, y: zero })}
						className="stroke-line"
					/>
				)}
				{takes && (
					<line
						data-part="takes"
						{...ends(now, takes)}
						strokeWidth={1.5}
						strokeDasharray="6 4"
						className="stroke-ink-2"
					/>
				)}
				{pace && (
					<line
						data-part="pace"
						{...ends(now, pace)}
						strokeWidth={2.5}
						strokeDasharray="0.1 6"
						strokeLinecap="round"
						style={{ stroke }}
					/>
				)}
				<svg
					viewBox="0 0 1000 1000"
					preserveAspectRatio="none"
					className="overflow-visible"
				>
					<path
						data-part="saved"
						d={stepsPath(zero, [...path.steps, now])}
						fill="none"
						strokeWidth={2.5}
						strokeLinejoin="round"
						vectorEffect="non-scaling-stroke"
						style={{ stroke }}
					/>
				</svg>
				<circle
					data-part="now"
					cx={percentAt(now.x)}
					cy={percentAt(now.y)}
					r={4.5}
					style={{ fill: stroke }}
				/>
				{target && (
					<circle
						data-part="target"
						cx={percentAt(target.x)}
						cy={percentAt(target.y)}
						r={4}
						strokeWidth={1.5}
						className="fill-page stroke-ink-2"
					/>
				)}
			</svg>
			<div
				aria-hidden="true"
				className={`${axisClass} mt-1 flex justify-between`}
			>
				<span>{path.fromText}</span>
				{path.hasAhead
					&& now.x >= TODAY_FITS.from
					&& now.x <= TODAY_FITS.to && (
						<span
							className="absolute -translate-x-1/2"
							style={{ left: percentAt(now.x) }}
						>
							{CHART_TEXT.today}
						</span>
					)}
				<span>{path.endText}</span>
			</div>
		</div>
	);
}

/** The key: each line's look beside what it says. */
function Key({
	goal,
	formats,
}: Readonly<Pick<ProgressChartProps, "goal" | "formats">>) {
	const { saved, takes, pace } = chartKey(goal, formats);
	const color = goalColor(goal.color);
	const lines = [
		{ text: saved, borderTop: `2.5px solid ${color}` },
		{ text: takes, borderTop: "1.5px dashed var(--ink-2)" },
		{ text: pace, borderTop: `3px dotted ${color}` },
	];
	return (
		<ul className="text-caption text-ink-2 figures flex flex-col gap-1">
			{lines
				.filter(({ text }) => text !== null)
				.map(({ text, borderTop }) => (
					<li
						key={text}
						className="flex items-center gap-2"
					>
						<span
							aria-hidden="true"
							className="w-5 flex-none"
							style={{ borderTop }}
						/>
						{text}
					</li>
				))}
		</ul>
	);
}

/**
 * Whether the Goal will be reached (BR-F06-38): solid, what was saved so far; dashed, what the
 * target date takes; dotted, where the pace leads. Drawn in SVG, since a canvas cannot read the
 * Goal's color (D-694), and named with its key's sentences. View as table lists each month. It
 * says once, for the panel's list as well, that the Transactions could not be read.
 */
export function ProgressChart({
	goal,
	rows,
	failed,
	onRetry,
	formats,
}: Readonly<ProgressChartProps>) {
	const heading = useId();
	const [asTable, setAsTable] = useState(false);
	const isEmpty = (rows?.length ?? goal.transactionCount) === 0;
	const hasPicture = !failed && !isEmpty;

	const picture = () => {
		if (failed)
			return (
				<RetryLine
					message={CHART_TEXT.failed}
					retryLabel={CHART_TEXT.retry}
					onRetry={onRetry}
				/>
			);
		if (isEmpty)
			return <p className="text-caption text-ink-2">{CHART_TEXT.none}</p>;
		if (rows && asTable)
			return (
				<FigureTable
					caption={CHART_TEXT.caption}
					columns={CHART_TEXT.columns}
					rows={progressRows(rows, formats)}
				/>
			);
		return (
			<>
				{rows ?
					<Plot
						goal={goal}
						rows={rows}
						label={chartLabel(chartKey(goal, formats))}
						formats={formats}
					/>
				:	<div
						role="status"
						aria-busy="true"
						aria-label={CHART_TEXT.loading}
					>
						<div className={`${plotClass} bg-soft rounded-control`} />
						<div className={`${axisClass} mt-1`} />
					</div>
				}
				{goal.state === "active" && (
					<Key
						goal={goal}
						formats={formats}
					/>
				)}
			</>
		);
	};

	return (
		<section
			aria-labelledby={heading}
			className="flex flex-col gap-2"
		>
			<div className="flex min-h-8 items-center justify-between gap-3 max-md:min-h-11">
				<h3
					id={heading}
					className="text-body text-ink figures font-semibold"
				>
					{chartTitle(goal, formats)}
				</h3>
				{hasPicture && rows && (
					<Button
						variant="ghost"
						size="sm"
						className="-me-3"
						onPress={() => setAsTable((was) => !was)}
					>
						{asTable ? CHART_TEXT.viewAsChart : CHART_TEXT.viewAsTable}
					</Button>
				)}
			</div>
			{picture()}
		</section>
	);
}
