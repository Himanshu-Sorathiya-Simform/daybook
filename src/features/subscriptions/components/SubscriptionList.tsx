"use client";

import { useState } from "react";
import {
	GridList as AriaGridList,
	GridListHeader as AriaGridListHeader,
	GridListSection as AriaGridListSection,
} from "react-aria-components";

import { Button } from "@/components/actions/Button";
import { DisclosureGroup } from "@/components/data/DisclosureGroup";
import { GroupHeader } from "@/components/data/GroupHeader";
import { Section } from "@/components/surfaces/Section";
import { type RowArrows, useRowArrows } from "@/hooks/useRowArrows";
import { cn } from "@/lib/cn";
import type { ExpenseCategory } from "@/lib/subscriptions/model";
import {
	endedToggle,
	flatOrder,
	groupHeader,
	listGroups,
	NO_RUNNING,
	shownRows,
} from "../lib/groups";
import type { Formats } from "../lib/labels";
import type { MenuAction } from "../lib/menu";
import { LIST_TEXT } from "../lib/messages";
import { pickedId, selectedIn } from "../lib/selection";
import type { SubscriptionList as SubscriptionListData } from "../lib/types";
import { CategoryFilterRow } from "./CategoryFilterRow";
import { SubscriptionRow } from "./SubscriptionRow";

export type SubscriptionListProps = {
	list: SubscriptionListData;
	formats: Formats;
	/** The selected Subscription's id, or `null`. */
	selected: string | null;
	onSelect: (id: string | null) => void;
	/** Whether the Ended group is open, and whether it shows all its rows (BR-F05-37). */
	endedOpen: boolean;
	onEndedOpenChange: (open: boolean) => void;
	endedAll: boolean;
	onEndedAllChange: (all: boolean) => void;
	onAction: (action: MenuAction, id: string) => void;
	/** What Up and Down do: select beside the docked panel, else only move focus, and nothing
	 * while the drawer is open (BR-F05-45, D-571). */
	arrows?: RowArrows;
	/** The category the list is narrowed to, and how to clear it (BR-F05-50). */
	category?: ExpenseCategory | null;
	onClearCategory?: () => void;
	className?: string;
};

/**
 * The Subscriptions as a list (BR-F05-37): the groups that are not ended under their headers,
 * each with the figure of its charges in the next 30 days, then Ended, collapsed until pressed,
 * newest end first, showing 5 and then "Show all 8" or "Show fewer". With none running, the
 * line "No running Subscriptions…" stands above. It is a React Aria grid list (D-171), and
 * Ended a second one inside a disclosure. A row selects its Subscription, and selecting it
 * again clears it.
 */
export function SubscriptionList({
	list,
	formats,
	selected,
	onSelect,
	endedOpen,
	onEndedOpenChange,
	endedAll,
	onEndedAllChange,
	onAction,
	arrows = "select",
	category = null,
	onClearCategory,
	className,
}: Readonly<SubscriptionListProps>) {
	// The rows' holder as state, so the shortcuts listen on it once it is on the page.
	const [holder, setHolder] = useState<HTMLDivElement | null>(null);
	const { groups, hasRunning } = listGroups(
		list.items,
		list.upcoming,
		formats.today,
	);
	const running = groups.filter((group) => group.key !== "ended");
	const ended = groups.find((group) => group.key === "ended");
	const runningIds = running.flatMap((group) => group.rows.map((r) => r.item.id));
	const endedRows = ended ? shownRows(ended, { endedAll }) : [];
	const endedIds = endedRows.map((row) => row.item.id);
	const toggle = ended ? endedToggle(ended.rows.length, endedAll) : null;

	useRowArrows({
		holder,
		ids: flatOrder(groups, { endedOpen, endedAll }),
		selected,
		onSelect,
		mode: arrows,
	});

	const rowOf = (row: (typeof endedRows)[number]) => (
		<SubscriptionRow
			key={row.item.id}
			row={row}
			formats={formats}
			onAction={onAction}
		/>
	);

	return (
		<Section className={cn("px-5 pt-1 pb-3 max-md:px-4", className)}>
			{category !== null && (
				<CategoryFilterRow
					category={category}
					onClear={() => onClearCategory?.()}
				/>
			)}
			<div ref={setHolder}>
				{!hasRunning && (
					<p className="text-body text-ink-2 pt-4 pb-1">{NO_RUNNING}</p>
				)}
				{running.length > 0 && (
					<AriaGridList
						aria-label={LIST_TEXT.label}
						selectionMode="single"
						selectedKeys={selectedIn(runningIds, selected)}
						onSelectionChange={(picked) => onSelect(pickedId(picked))}
						// Letters are the page's shortcuts (BR-F05-45).
						disallowTypeAhead
						className="flex flex-col outline-none"
					>
						{running.map((group) => {
							const header = groupHeader(group, formats);
							return (
								<AriaGridListSection
									key={group.key}
									id={`group:${group.key}`}
									className="flex flex-col"
								>
									<AriaGridListHeader>
										<GroupHeader
											label={header.label}
											{...(header.figure === null ?
												{}
											:	{ figures: header.figure })}
										/>
									</AriaGridListHeader>
									{group.rows.map(rowOf)}
								</AriaGridListSection>
							);
						})}
					</AriaGridList>
				)}
				{ended && (
					<DisclosureGroup
						label={groupHeader(ended, formats).label}
						aside={endedOpen && LIST_TEXT.newestFirst}
						isOpen={endedOpen}
						onOpenChange={onEndedOpenChange}
					>
						<AriaGridList
							aria-label={groupHeader(ended, formats).label}
							selectionMode="single"
							selectedKeys={selectedIn(endedIds, selected)}
							onSelectionChange={(picked) =>
								onSelect(pickedId(picked))
							}
							disallowTypeAhead
							className="flex flex-col outline-none"
						>
							{endedRows.map(rowOf)}
						</AriaGridList>
						{toggle !== null && (
							<Button
								size="sm"
								variant="row"
								onPress={() => onEndedAllChange(!endedAll)}
							>
								{toggle}
							</Button>
						)}
					</DisclosureGroup>
				)}
			</div>
		</Section>
	);
}
