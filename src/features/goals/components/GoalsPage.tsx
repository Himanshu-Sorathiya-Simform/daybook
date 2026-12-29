"use client";

import { useRef, useState } from "react";

import { EmptyState } from "@/components/feedback/EmptyState";
import { Section } from "@/components/surfaces/Section";
import { useDocked } from "@/hooks/useDocked";
import { useGoals } from "@/hooks/useGoals";
import { useOnline } from "@/hooks/useOnline";
import { useOpenParam } from "@/hooks/useOpenParam";
import { arrowsFor } from "@/hooks/useRowArrows";
import { useStoredChoice } from "@/hooks/useStoredChoice";
import { useWideWindow } from "@/hooks/useWideWindow";
import { cn } from "@/lib/cn";
import { asOfText } from "@/lib/date-format";
import type { GoalFormats } from "@/lib/goals/labels";
import { pageShape } from "@/lib/page-shape";
import { useGoalSelection } from "../hooks/useGoalSelection";
import { useGoalShortcuts } from "../hooks/useGoalShortcuts";
import { PAGE_TEXT } from "../lib/messages";
import { activeCountText, emptyBody } from "../lib/summary";
import {
	GOAL_VIEWS,
	type GoalsView,
	shownView,
	VIEW_COOKIE,
	VIEW_KEY,
} from "../lib/view";
import { GoalList } from "./GoalList";
import { GoalPanel } from "./GoalPanel";
import { GoalsHeader } from "./GoalsHeader";
import { GoalsSkeleton } from "./GoalsSkeleton";
import { GoalsSummary } from "./GoalsSummary";

export type GoalsPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: GoalFormats;
	/** The view this device last showed and whether its window was 768 px or wider, from its
	 * cookies, for the server's draw (D-629). */
	initialView?: GoalsView;
	initialWide?: boolean;
};

/**
 * The Goals page (F06 section 6), from top to bottom: the header, the summary and the list
 * (BR-F06-22). Loading shows a skeleton; a user with no Goal, the empty message alone
 * (BR-F06-45); a failed load, or no connection with nothing saved, the error with Retry.
 * Offline, the saved list stays with "as of" beside the title.
 * - **The view:** List or Timeline from 768 px, remembered on the device; below, the List.
 * - **The panel** (BR-F06-23): beside the list from 1180 px, where Up and Down select; below, a
 *   drawer while a Goal is selected, where they only move focus. It is left out while loading,
 *   on error and with no Goal. `?open=<id>` selects a Goal, opening its group when it ended.
 */
export function GoalsPage({
	locale,
	initialView = "list",
	initialWide = false,
}: Readonly<GoalsPageProps>) {
	const online = useOnline();
	const query = useGoals();
	const [open, setOpen] = useState({ completed: false, archived: false });
	const [stored, setStored] = useStoredChoice<GoalsView>(
		VIEW_KEY,
		GOAL_VIEWS,
		"list",
		initialView,
		VIEW_COOKIE,
	);
	const view = shownView(stored, useWideWindow(initialWide));
	const list = query.data;
	const { failed, isEmpty, showPanel } = pageShape(
		list,
		query.isError || query.fetchStatus === "paused",
	);

	const column = useRef<HTMLDivElement>(null);
	const { selected, choose } = useGoalSelection(list?.items);
	const docked = useDocked();
	const drawerOpen = showPanel && !docked && selected !== null;
	useOpenParam(list?.items, (goal) => {
		choose(goal?.id ?? null);
		if (goal && goal.state !== "active")
			setOpen((was) => ({ ...was, [goal.state]: true }));
	});
	const focusRow = (id: string) =>
		column.current
			?.querySelector<HTMLElement>(`[data-key="${CSS.escape(id)}"]`)
			?.focus();
	/** Selects a row that was pressed or reached. It takes the focus first: a mouse press
	 * selects before it focuses, and the drawer gives focus back to what had it on opening. */
	const select = (id: string | null) => {
		if (id !== null) focusRow(id);
		choose(id);
	};
	/** Clears the selection. Docked, the button that had the focus is gone, so the row takes
	 * it here; the drawer gives it back by itself. */
	const close = () => {
		if (docked && selected !== null) focusRow(selected);
		choose(null);
	};
	useGoalShortcuts({ selected, onClear: close });

	const body = () => {
		if (list && !isEmpty)
			return (
				<>
					<GoalsSummary
						list={list}
						formats={locale}
					/>
					<GoalList
						items={list.items}
						view={view}
						formats={locale}
						open={open}
						onOpenChange={(state, isOpen) =>
							setOpen((was) => ({ ...was, [state]: isOpen }))
						}
						selected={selected}
						onSelect={select}
						arrows={arrowsFor(drawerOpen, docked)}
					/>
				</>
			);
		if (list)
			return (
				<Section>
					<EmptyState
						title={PAGE_TEXT.emptyTitle}
						body={emptyBody(
							list.summary.unallocatedAllTimeMinor,
							locale,
						)}
					/>
				</Section>
			);
		if (failed)
			return (
				<Section>
					<EmptyState
						title={PAGE_TEXT.loadFailed}
						body={PAGE_TEXT.loadFailedBody}
						action={PAGE_TEXT.retry}
						onAction={() => void query.refetch()}
					/>
				</Section>
			);
		return <GoalsSkeleton />;
	};

	return (
		<div
			className={cn(
				showPanel
					&& "dock:grid dock:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)] dock:items-start gap-5",
				"px-8 py-7 max-md:px-4 max-md:py-5",
			)}
		>
			<div
				ref={column}
				className="flex min-w-0 flex-col gap-4"
			>
				<GoalsHeader
					count={list && !isEmpty ? activeCountText(list.summary) : null}
					asOf={asOfText(online, query.dataUpdatedAt, locale)}
					view={view}
					onViewChange={setStored}
					hasSwitch={
						list?.items.some((goal) => goal.state === "active") ?? false
					}
				/>
				{body()}
			</div>
			{list && showPanel && (
				<GoalPanel
					isDocked={docked}
					list={list}
					selected={selected}
					formats={locale}
					onClose={close}
				/>
			)}
		</div>
	);
}
