"use client";

import type { RefObject } from "react";
import {
	Dialog as AriaDialog,
	Heading as AriaHeading,
	Popover as AriaPopover,
} from "react-aria-components";

import { Button } from "@/components/actions/Button";
import { GoalMark } from "@/components/data/GoalMark";
import { cn } from "@/lib/cn";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { EndedState } from "@/lib/goals/model";
import { freeIncludesText } from "@/lib/goals/messages";
import { limitRows, makeRoomText } from "../lib/limit";
import { LIMIT_TEXT } from "../lib/messages";

export type LimitPopoverProps = {
	/** What it opens at: New Goal, Reopen, an idea, or the form's button. */
	anchor: RefObject<HTMLElement | null>;
	list: GoalList;
	/** The Goal to reopen, or `null` for a new one. */
	reopen: GoalItem | null;
	formats: GoalFormats;
	/** Opens Complete or Archive on a Goal; the popover closes with it. */
	onEnd: (goal: GoalItem, to: EndedState) => void;
	onClose: () => void;
};

/**
 * "Free includes 3 active Goals" (BR-F06-30): instead of a dead button, every active Goal with
 * the way to make room, Complete or Archive. It takes the focus; Escape or a press outside closes
 * it and gives the focus back.
 */
export function LimitPopover({
	anchor,
	list,
	reopen,
	formats,
	onEnd,
	onClose,
}: Readonly<LimitPopoverProps>) {
	const { activeCount, limit } = list.summary;
	if (limit === null) return null;
	return (
		<AriaPopover
			triggerRef={anchor}
			isOpen
			// It only ever reports closing.
			onOpenChange={onClose}
			placement="bottom end"
			offset={6}
			className={cn(
				"border-line bg-page shadow-popover rounded-section z-50 w-92.5 max-w-[calc(100vw-2rem)] overflow-auto border",
				"entering:opacity-0 exiting:opacity-0 transition-opacity duration-(--dur-fast) ease-out",
			)}
		>
			<AriaDialog className="flex flex-col p-4 outline-none">
				<AriaHeading
					slot="title"
					className="text-body text-ink font-semibold"
				>
					{freeIncludesText(limit)}
				</AriaHeading>
				<p className="text-caption text-ink-2 mt-0.5 mb-2 wrap-anywhere">
					{makeRoomText({ activeCount, limit }, reopen?.name ?? null)}
				</p>
				<ul className="flex flex-col">
					{limitRows(list.items, formats).map(
						({ goal, detail, action }) => (
							<li
								key={goal.id}
								className="border-line flex min-h-12 items-center gap-2.5 border-t py-1"
							>
								<GoalMark
									icon={goal.icon}
									color={goal.color}
									size="sm"
								/>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-label text-ink font-semibold wrap-anywhere">
										{goal.name}
									</span>{" "}
									<span className="text-caption text-ink-2 figures">
										{detail}
									</span>
								</span>
								<Button
									variant="row"
									size="sm"
									aria-label={`${LIMIT_TEXT[action]} ${goal.name}`}
									onPress={() =>
										onEnd(
											goal,
											action === "complete" ? "completed" : (
												"archived"
											),
										)
									}
								>
									{LIMIT_TEXT[action]}
								</Button>
							</li>
						),
					)}
				</ul>
			</AriaDialog>
		</AriaPopover>
	);
}
