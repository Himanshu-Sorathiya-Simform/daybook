import { useId } from "react";

import { Skeleton } from "@/components/feedback/Skeleton";
import { MONEY_TEXT } from "../lib/messages";
import type { Effect } from "../lib/money";

/** "16.7% → 33.3%", read out as "16.7% becomes 33.3%". */
export function BeforeAfter({
	before,
	after,
}: Readonly<Pick<Effect, "before" | "after">>) {
	return (
		<>
			{before}
			<span
				aria-hidden="true"
				className="text-ink-3"
			>
				{" → "}
			</span>
			<span className="sr-only">{` ${MONEY_TEXT.becomes} `}</span>
			<span className="text-ink font-semibold">{after}</span>
		</>
	);
}

/** What a line says of its figure: that it is loading, that it stays the same, or both sides. */
function figureOf({ before, after, isLoading }: Effect) {
	if (isLoading)
		return (
			<>
				<Skeleton className="mt-1 w-40" />
				<span className="sr-only">{MONEY_TEXT.loading}</span>
			</>
		);
	if (before === after) return `${before}, ${MONEY_TEXT.noChange}`;
	return <BeforeAfter {...{ before, after }} />;
}

/** "What changes" in a dialog that moves money (BR-F06-24, BR-F06-25): each figure before and
 * after. One that stays the same says so, and one that is loading keeps its place. */
export function WhatChanges({ effects }: Readonly<{ effects: readonly Effect[] }>) {
	const id = useId();
	return (
		<section
			aria-labelledby={id}
			className="flex flex-col gap-1.5"
		>
			<h3
				id={id}
				className="text-caption text-ink font-semibold"
			>
				{MONEY_TEXT.whatChanges}
			</h3>
			<dl className="bg-soft rounded-control text-label figures px-3.5 py-1">
				{effects.map((effect, index) => (
					<div
						// A Goal can have any name, also that of another line.
						key={index}
						className="border-line flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-t py-2 first:border-t-0"
					>
						<dt className="text-ink min-w-0 wrap-anywhere">
							{effect.label}
						</dt>
						<dd className="text-ink-2">{figureOf(effect)}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}
