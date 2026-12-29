"use client";

import { useState } from "react";

import { EmptyState } from "@/components/feedback/EmptyState";
import { Section } from "@/components/surfaces/Section";
import { useGoals } from "@/hooks/useGoals";
import { useOnline } from "@/hooks/useOnline";
import { asOfText } from "@/lib/date-format";
import type { GoalFormats } from "@/lib/goals/labels";
import { pageShape } from "@/lib/page-shape";
import { PAGE_TEXT } from "../lib/messages";
import { activeCountText, emptyBody } from "../lib/summary";
import { GoalList } from "./GoalList";
import { GoalsHeader } from "./GoalsHeader";
import { GoalsSkeleton } from "./GoalsSkeleton";
import { GoalsSummary } from "./GoalsSummary";

export type GoalsPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: GoalFormats;
};

/**
 * The Goals page (F06 section 6), from top to bottom: the header, the summary and the list
 * (BR-F06-22). Loading shows a skeleton; a user with no Goal, the empty message alone
 * (BR-F06-45); a failed load, or no connection with nothing saved, the error with Retry.
 * Offline, the saved list stays with "as of" beside the title.
 */
export function GoalsPage({ locale }: Readonly<GoalsPageProps>) {
	const online = useOnline();
	const query = useGoals();
	const [open, setOpen] = useState({ completed: false, archived: false });
	const list = query.data;
	const { failed, isEmpty } = pageShape(
		list,
		query.isError || query.fetchStatus === "paused",
	);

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
						formats={locale}
						open={open}
						onOpenChange={(state, isOpen) =>
							setOpen((was) => ({ ...was, [state]: isOpen }))
						}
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
		<div className="flex min-w-0 flex-col gap-4 px-8 py-7 max-md:px-4 max-md:py-5">
			<GoalsHeader
				count={list && !isEmpty ? activeCountText(list.summary) : null}
				asOf={asOfText(online, query.dataUpdatedAt, locale)}
			/>
			{body()}
		</div>
	);
}
