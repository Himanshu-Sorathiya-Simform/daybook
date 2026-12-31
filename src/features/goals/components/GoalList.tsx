"use client";

import { useMemo, useState } from "react";
import { GridList as AriaGridList } from "react-aria-components";

import { DisclosureGroup } from "@/components/data/DisclosureGroup";
import { GroupHeader } from "@/components/data/GroupHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Section } from "@/components/surfaces/Section";
import { type RowArrows, useRowArrows } from "@/hooks/useRowArrows";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { EndedState } from "@/lib/goals/model";
import { pickedId, selectedIn } from "@/lib/selection";
import { LIST_TEXT, PAGE_TEXT } from "../lib/messages";
import { groupGoals, stillInText } from "../lib/rows";
import type { StatusAction } from "../lib/status";
import { toGoText } from "../lib/summary";
import type { GoalsView } from "../lib/view";
import { GoalRow } from "./GoalRow";
import { GoalTimeline } from "./GoalTimeline";

export type GoalListProps = {
	items: readonly GoalItem[];
	formats: GoalFormats;
	/** How the active Goals show. The ended ones are always rows. */
	view: GoalsView;
	/** Which of Completed and Archived are open. */
	open: Record<EndedState, boolean>;
	onOpenChange: (state: EndedState, isOpen: boolean) => void;
	/** The selected Goal's id, or `null`. Selecting it again clears it. */
	selected: string | null;
	onSelect: (id: string | null) => void;
	/** New Goal, when none is active. */
	onAdd: () => void;
	/** The button beside a status: Mark as completed, or Choose a new date. */
	onStatusAction: (goal: GoalItem, action: StatusAction) => void;
	/** What Up and Down do (BR-F06-39). */
	arrows: RowArrows;
};

/** Rows of one group, as a React Aria grid list (D-171). */
function Rows({
	label,
	goals,
	formats,
	selected,
	onSelect,
	onStatusAction,
}: Readonly<
	{ label: string; goals: readonly GoalItem[] } & Pick<
		GoalListProps,
		"formats" | "selected" | "onSelect" | "onStatusAction"
	>
>) {
	return (
		<AriaGridList
			aria-label={label}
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
				<GoalRow
					key={goal.id}
					goal={goal}
					formats={formats}
					onStatusAction={(action) => onStatusAction(goal, action)}
				/>
			))}
		</AriaGridList>
	);
}

/**
 * The Goals (BR-F06-22): the active ones, as rows or on the Timeline, under "Active · 2" with what is left to go,
 * or a line saying there are none; then Completed and Archived, each only when it has Goals,
 * collapsed until pressed, and naming the money still in it while collapsed.
 */
export function GoalList({
	items,
	formats,
	view,
	open,
	onOpenChange,
	selected,
	onSelect,
	onAdd,
	onStatusAction,
	arrows,
}: Readonly<GoalListProps>) {
	// The rows' holder as state, so the shortcuts listen on it once it is on the page.
	const [holder, setHolder] = useState<HTMLDivElement | null>(null);
	// Kept while the Goals are the same, so selecting one does not lay the Timeline out again.
	const groups = useMemo(() => groupGoals(items), [items]);
	const { active } = groups;
	const ended = (["completed", "archived"] as const).filter(
		(state) => groups[state].length > 0,
	);
	const toGo = toGoText(active, formats);
	const figures = toGo === null ? {} : { figures: toGo };
	const shown = [
		...active,
		...ended.filter((state) => open[state]).flatMap((state) => groups[state]),
	];
	useRowArrows({
		holder,
		ids: shown.map((goal) => goal.id),
		selected,
		onSelect,
		mode: arrows,
	});
	return (
		<div
			ref={setHolder}
			className="flex min-w-0 flex-col gap-4"
		>
			{active.length > 0 ?
				<Section className="px-5 pt-1 pb-3 max-md:px-4">
					<GroupHeader
						label={`${LIST_TEXT.active} · ${active.length}`}
						{...figures}
					/>
					{view === "timeline" ?
						<GoalTimeline
							goals={active}
							formats={formats}
							selected={selected}
							onSelect={onSelect}
						/>
					:	<Rows
							label={LIST_TEXT.active}
							goals={active}
							formats={formats}
							selected={selected}
							onSelect={onSelect}
							onStatusAction={onStatusAction}
						/>
					}
				</Section>
			:	<Section>
					<EmptyState
						title={PAGE_TEXT.noActive}
						body={PAGE_TEXT.noActiveBody}
						action={PAGE_TEXT.add}
						onAction={onAdd}
					/>
				</Section>
			}
			{ended.length > 0 && (
				<Section className="px-5 pt-1 pb-3 max-md:px-4">
					{ended.map((state) => (
						<DisclosureGroup
							key={state}
							label={`${LIST_TEXT[state]} · ${groups[state].length}`}
							aside={
								open[state] ?
									LIST_TEXT.newestFirst
								:	stillInText(groups[state], formats)
							}
							isOpen={open[state]}
							onOpenChange={(isOpen) => onOpenChange(state, isOpen)}
						>
							<Rows
								label={LIST_TEXT[state]}
								goals={groups[state]}
								formats={formats}
								selected={selected}
								onSelect={onSelect}
								onStatusAction={onStatusAction}
							/>
						</DisclosureGroup>
					))}
				</Section>
			)}
		</div>
	);
}
