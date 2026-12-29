"use client";

import { GridList as AriaGridList } from "react-aria-components";

import { DisclosureGroup } from "@/components/data/DisclosureGroup";
import { GroupHeader } from "@/components/data/GroupHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Section } from "@/components/surfaces/Section";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalState } from "@/lib/goals/model";
import { LIST_TEXT, PAGE_TEXT } from "../lib/messages";
import { groupGoals, stillInText } from "../lib/rows";
import { toGoText } from "../lib/summary";
import { GoalRow } from "./GoalRow";

export type EndedState = Exclude<GoalState, "active">;

export type GoalListProps = {
	items: readonly GoalItem[];
	formats: GoalFormats;
	/** Which of Completed and Archived are open. */
	open: Record<EndedState, boolean>;
	onOpenChange: (state: EndedState, isOpen: boolean) => void;
};

/** Rows of one group, as a React Aria grid list (D-171). */
function Rows({
	label,
	goals,
	formats,
}: Readonly<{
	label: string;
	goals: readonly GoalItem[];
	formats: GoalFormats;
}>) {
	return (
		<AriaGridList
			aria-label={label}
			// Letters are the page's shortcuts (BR-F06-39).
			disallowTypeAhead
			className="flex flex-col outline-none"
		>
			{goals.map((goal) => (
				<GoalRow
					key={goal.id}
					goal={goal}
					formats={formats}
				/>
			))}
		</AriaGridList>
	);
}

/**
 * The Goals as a list (BR-F06-22): the active ones under "Active · 2" with what is left to go,
 * or a line saying there are none; then Completed and Archived, each only when it has Goals,
 * collapsed until pressed, and naming the money still in it while collapsed.
 */
export function GoalList({
	items,
	formats,
	open,
	onOpenChange,
}: Readonly<GoalListProps>) {
	const groups = groupGoals(items);
	const { active } = groups;
	const ended = (["completed", "archived"] as const).filter(
		(state) => groups[state].length > 0,
	);
	const toGo = toGoText(active, formats);
	return (
		<>
			{active.length > 0 ?
				<Section className="px-5 pt-1 pb-3 max-md:px-4">
					<GroupHeader
						label={`${LIST_TEXT.active} · ${active.length}`}
						{...(toGo === null ? {} : { figures: toGo })}
					/>
					<Rows
						label={LIST_TEXT.active}
						goals={active}
						formats={formats}
					/>
				</Section>
			:	<Section>
					<EmptyState
						title={PAGE_TEXT.noActive}
						body={PAGE_TEXT.noActiveBody}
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
							/>
						</DisclosureGroup>
					))}
				</Section>
			)}
		</>
	);
}
