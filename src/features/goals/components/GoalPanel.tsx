"use client";

import type { ReactNode } from "react";

import { DockedPanel } from "@/components/surfaces/DockedPanel";
import { Drawer } from "@/components/surfaces/Drawer";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { PANEL_TEXT } from "../lib/messages";
import { GoalDetail } from "./GoalDetail";
import { GoalOverview } from "./GoalOverview";

export type GoalPanelProps = {
	/** From 1180 px wide the panel sits beside the list; below, it is a drawer. */
	isDocked: boolean;
	list: GoalList;
	/** The selected Goal's id, or `null`. */
	selected: string | null;
	formats: GoalFormats;
	/** The Undo notice, when it is about the selected Goal. */
	notice?: ReactNode;
	onAddMoney: (goal: GoalItem) => void;
	onTakeOut: (goal: GoalItem) => void;
	/** Opens Edit on the selected Goal, on its date when `atDate`. */
	onEdit: (goal: GoalItem, atDate: boolean) => void;
	/** Clears the selection: Close details, and the drawer's Escape and scrim. */
	onClose: () => void;
};

/**
 * The Goals panel (BR-F06-23). Docked, it is a sticky column that always shows: what the Goals
 * take each month, or the selected one. Below 1180 px it shows only while one is selected, as a
 * drawer from the right, the full width of a phone.
 */
export function GoalPanel({
	isDocked,
	list,
	selected,
	formats,
	notice,
	onAddMoney,
	onTakeOut,
	onEdit,
	onClose,
}: Readonly<GoalPanelProps>) {
	const goal = list.items.find((each) => each.id === selected);
	const detail = goal && (
		<GoalDetail
			key={goal.id}
			goal={goal}
			formats={formats}
			limit={list.summary.limit}
			notice={notice}
			onAddMoney={() => onAddMoney(goal)}
			onTakeOut={() => onTakeOut(goal)}
			onEdit={(atDate) => onEdit(goal, atDate)}
			onClose={onClose}
		/>
	);
	if (!isDocked) {
		return (
			<Drawer
				label={PANEL_TEXT.label}
				isOpen={goal !== undefined}
				// It only ever reports closing: a selection is what opens it.
				onOpenChange={onClose}
				className="px-5.5 py-5"
			>
				{detail}
			</Drawer>
		);
	}
	return (
		<DockedPanel label={PANEL_TEXT.label}>
			{detail ?? (
				<GoalOverview
					list={list}
					formats={formats}
				/>
			)}
		</DockedPanel>
	);
}
