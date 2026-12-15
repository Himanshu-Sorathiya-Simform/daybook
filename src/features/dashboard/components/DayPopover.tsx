"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { KeyboardEvent } from "react";

import { IconButton } from "@/components/actions/IconButton";
import { TransactionRow } from "@/components/data/TransactionRow";
import { TransactionRowSkeleton } from "@/components/data/TransactionRowSkeleton";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TextLink } from "@/components/navigation/TextLink";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { formatDayHeader, formatDayMonth } from "@/lib/date-format";
import type { PageLocale } from "@/lib/profile";
import { groupFigures, rowDisplay } from "@/lib/transactions/labels";
import { useDayTransactions } from "../hooks/useDayTransactions";
import { openDayIn, PAGE_TEXT } from "../lib/messages";
import { DAY_ROWS } from "../lib/paths";
import { dayHref } from "../lib/summary";

/** The rows the popover holds a place for while its day loads: two of the 4 it can list. */
const SKELETON_ROWS = 2;

export type DayPopoverProps = {
	/** The day, `YYYY-MM-DD`. */
	date: string;
	locale: PageLocale;
	/** Whether the day before and the day after are in the month and not in the future. */
	canPrev: boolean;
	canNext: boolean;
	/** Shows the neighboring day. */
	onMove: (delta: -1 | 1) => void;
	onClose: () => void;
};

/**
 * The day popover (BR-F08-31): a dialog named by its date, floating under the strip over
 * whatever is below it, so it takes no room and the summary never changes height (D-648). It
 * positions itself against the nearest positioned ancestor, which the page makes the strip's
 * wrapper, and is as wide as the strip. It shows the day's In and Out ("Nothing recorded"
 * without rows), its first 4 Transactions in the compact row, and a link to the day in
 * Transactions. Previous day, Next day and the left and right arrows show the
 * neighboring day; Escape and Close close it. Where the day cannot go on, its button is
 * disabled and the arrow does nothing (D-643). It never takes focus: the day's bar keeps it.
 */
export function DayPopover({
	date,
	locale,
	canPrev,
	canNext,
	onMove,
	onClose,
}: Readonly<DayPopoverProps>) {
	const query = useDayTransactions(date);
	const title = formatDayHeader(date, locale);
	const dayMonth = formatDayMonth(date, locale);
	const total = query.data?.groups[0];
	const figures =
		(total && groupFigures("day", total, locale))
		|| DASHBOARD_MESSAGES.nothingRecorded;

	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "Escape") {
			event.stopPropagation();
			onClose();
		} else if (event.key === "ArrowLeft" && canPrev) {
			event.preventDefault();
			onMove(-1);
		} else if (event.key === "ArrowRight" && canNext) {
			event.preventDefault();
			onMove(1);
		}
	};

	const body = () => {
		if (query.isError) {
			return (
				<EmptyState
					compact
					title={DASHBOARD_MESSAGES.widgetFailed}
					action={PAGE_TEXT.retry}
					onAction={() => void query.refetch()}
				/>
			);
		}
		if (!query.data) {
			return (
				<div aria-hidden="true">
					{Array.from({ length: SKELETON_ROWS }, (_, index) => (
						<TransactionRowSkeleton
							key={index}
							density="compact"
						/>
					))}
				</div>
			);
		}
		return (
			<ul className="flex flex-col">
				{query.data.items.slice(0, DAY_ROWS).map((row) => (
					<li key={row.id}>
						<TransactionRow
							{...rowDisplay(row, "day", locale)}
							density="compact"
						/>
					</li>
				))}
			</ul>
		);
	};

	return (
		// The dialog's keys act wherever focus is inside it.
		<div
			role="dialog"
			aria-label={title}
			aria-busy={!query.data && !query.isError}
			onKeyDown={onKeyDown}
			className="border-line bg-page shadow-popover rounded-section absolute inset-x-0 top-full z-20 mt-2 flex flex-col gap-1.5 border px-4 py-3.5"
		>
			<div className="flex items-center gap-2">
				<b className="text-body-lg font-bold">{title}</b>
				<span className="text-caption text-ink-2 figures min-w-0 truncate">
					{query.data ? figures : ""}
				</span>
				<span className="flex-1" />
				<IconButton
					icon={ChevronLeft}
					label={PAGE_TEXT.previousDay}
					variant="plain"
					size="sm"
					isDisabled={!canPrev}
					onPress={() => onMove(-1)}
				/>
				<IconButton
					icon={ChevronRight}
					label={PAGE_TEXT.nextDay}
					variant="plain"
					size="sm"
					isDisabled={!canNext}
					onPress={() => onMove(1)}
				/>
				<IconButton
					icon={X}
					label={PAGE_TEXT.closeDay}
					variant="plain"
					size="sm"
					onPress={onClose}
				/>
			</div>
			{body()}
			<TextLink
				href={dayHref(date, locale.currency)}
				className="mt-1 self-start"
			>
				{openDayIn(dayMonth)}
			</TextLink>
		</div>
	);
}
