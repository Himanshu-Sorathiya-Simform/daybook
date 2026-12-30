"use client";

import { useRef, useState } from "react";

import { EmptyState } from "@/components/feedback/EmptyState";
import { UndoNotice } from "@/components/feedback/UndoNotice";
import { Section } from "@/components/surfaces/Section";
import { useDocked } from "@/hooks/useDocked";
import { pageAddButtons, rowSelector, useLostFocus } from "@/hooks/useLostFocus";
import { useGoals } from "@/hooks/useGoals";
import { useLinkParam } from "@/hooks/useLinkParam";
import { useOnline } from "@/hooks/useOnline";
import { useOpenParam } from "@/hooks/useOpenParam";
import { arrowsFor } from "@/hooks/useRowArrows";
import { useStoredChoice } from "@/hooks/useStoredChoice";
import { useWideWindow } from "@/hooks/useWideWindow";
import { cn } from "@/lib/cn";
import { asOfText } from "@/lib/date-format";
import type { WeekStart } from "@/lib/geo";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { EndedState } from "@/lib/goals/model";
import { CHOOSE_PARAM } from "@/lib/open-param";
import { pageShape } from "@/lib/page-shape";
import { useGoalNotice } from "../hooks/useGoalNotice";
import { useGoalSelection } from "../hooks/useGoalSelection";
import { useGoalShortcuts } from "../hooks/useGoalShortcuts";
import { useReopenGoal } from "../hooks/useReopenGoal";
import type { GoalPreset } from "../lib/ideas";
import { isAtLimit } from "../lib/limit";
import { PAGE_TEXT } from "../lib/messages";
import { type Confirmed, writtenGoal } from "../lib/notices";
import { activeCountText, emptyBody } from "../lib/summary";
import {
	GOAL_VIEWS,
	type GoalsView,
	shownView,
	VIEW_COOKIE,
	VIEW_KEY,
} from "../lib/view";
import { AddMoneyDialog, type MoneyDialogProps } from "./AddMoneyDialog";
import { ChooseGoalsDialog } from "./ChooseGoalsDialog";
import { ConflictDialog } from "./ConflictDialog";
import { DeleteGoalDialog } from "./DeleteGoalDialog";
import { EndGoalDialog } from "./EndGoalDialog";
import type { GoalActions } from "./GoalDetail";
import { GoalFormDialog } from "./GoalFormDialog";
import { GoalIdeas } from "./GoalIdeas";
import { GoalList } from "./GoalList";
import { GoalPanel } from "./GoalPanel";
import { GoalsHeader } from "./GoalsHeader";
import { GoalsLockNotice } from "./GoalsLockNotice";
import { GoalsSkeleton } from "./GoalsSkeleton";
import { GoalsSummary } from "./GoalsSummary";
import { LimitPopover } from "./LimitPopover";
import { ShareOutDialog } from "./ShareOutDialog";
import { TakeOutDialog } from "./TakeOutDialog";

export type GoalsPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: GoalFormats;
	/** The profile's first day of the week, for the form's calendar. */
	firstDayOfWeek: WeekStart;
	/** The view this device last showed and whether its window was 768 px or wider, from its
	 * cookies, for the server's draw (D-629). */
	initialView?: GoalsView;
	initialWide?: boolean;
};

/** A write's button can be far down the panel, and its notice stands near the top. The panel's
 * header stays over it, hence the margin where this is used. */
const reveal = (notice: HTMLElement | null) =>
	notice?.scrollIntoView?.({ block: "nearest" });

/** Complete or Archive, by what the Goal becomes. */
type EndDialog = { kind: "end"; goal: GoalItem; to: EndedState };

/** The dialog that is open: New Goal or Edit, Add money, Take money out, Share out, Complete,
 * Archive, Delete or the choice of editable Goals. */
type OpenDialog =
	| {
			kind: "form";
			/** `null` for New Goal. */
			goal: GoalItem | null;
			preset?: GoalPreset;
			atDate?: boolean;
	  }
	| { kind: "add" | "take-out" | "delete"; goal: GoalItem }
	| EndDialog
	| { kind: "share"; goal: null }
	| {
			kind: "choose";
			/** The locked Goal it was opened from, or `null`. */
			goal: GoalItem | null;
	  };

/**
 * The Goals page (F06 section 6), from top to bottom: the header, what a lapse of Premium locked,
 * the summary and the list (BR-F06-22). Loading shows a skeleton; a user with no Goal, the empty message with
 * its ideas (BR-F06-45); a failed load, or no connection with nothing saved, the error with Retry.
 * Offline, the saved list stays with "as of" beside the title.
 * - **The view:** List or Timeline from 768 px, remembered on the device; below, the List.
 * - **The panel** (BR-F06-23): beside the list from 1180 px, where Up and Down select; below, a
 *   drawer while a Goal is selected, where they only move focus. It is left out while loading,
 *   on error and with no Goal. `?open=<id>` selects a Goal, opening its group when it ended.
 * - **Writes:** New Goal and Edit are one form (BR-F06-27); Add money, Take money out and Share
 *   out move money (BR-F06-24 to BR-F06-26); Complete, Archive and Delete ask first, and Reopen
 *   does not (BR-F06-28, BR-F06-20). At the limit New Goal and Reopen open the popover that makes
 *   room, over the form when the server finds it full (BR-F06-30). A confirmed one shows the
 *   notice, with Undo except after a delete, in the panel when it is about the selected Goal,
 *   else above the list.
 * - **Locks** (BR-F06-15, BR-F06-40): the notice, a locked Goal's panel and `?choose=1` open the
 *   choice of editable Goals.
 */
export function GoalsPage({
	locale,
	firstDayOfWeek,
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
		column.current?.querySelector<HTMLElement>(rowSelector(id))?.focus();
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

	const [dialog, setDialog] = useState<OpenDialog | null>(null);
	/** Complete or Archive over the form, which keeps its values under it. */
	const [over, setOver] = useState<EndDialog | null>(null);
	/** The limit popover, for the Goal to reopen or a new one. */
	const [limit, setLimit] = useState<{ reopen: GoalItem | null } | null>(null);
	/** What the popover opened at: over the form, a control of the form. */
	const anchor = useRef<HTMLElement | null>(null);
	const openLimit = (reopen: GoalItem | null) => {
		const pressed = document.activeElement;
		anchor.current =
			pressed instanceof HTMLElement && pressed !== document.body ?
				pressed
			:	(pageAddButtons(column.current)[0] ?? null);
		setLimit({ reopen });
	};
	const chooseGoals = (goal: GoalItem | null) =>
		setDialog({ kind: "choose", goal });
	// The lapse banner of every other page leads here. With nothing locked there is no choice.
	useLinkParam(CHOOSE_PARAM, list !== undefined, () => {
		if (list && list.summary.lockedCount > 0) chooseGoals(null);
	});
	const notices = useGoalNotice(locale);
	const openForm = (form: Omit<Extract<OpenDialog, { kind: "form" }>, "kind">) => {
		anchor.current = null;
		setDialog({ kind: "form", ...form });
	};
	const add = (preset?: GoalPreset) => {
		if (list && isAtLimit(list.summary)) openLimit(null);
		else openForm({ goal: null, ...(preset ? { preset } : {}) });
	};
	const edit = (goal: GoalItem, atDate: boolean) => openForm({ goal, atDate });
	const end = (to: EndedState) => (goal: GoalItem) =>
		setDialog({ kind: "end", goal, to });
	/** A confirmed write shows its notice, and its Goal becomes the selection when the panel is
	 * docked or something was selected. Share out is about several, and leaves it (D-704). */
	const confirmed = (write: Confirmed) => {
		notices.confirm(write);
		const goalId = writtenGoal(write);
		if (goalId !== null && (docked || selected !== null)) choose(goalId);
		if (write.kind === "delete" && write.before.id === selected) choose(null);
		if (write.kind === "complete" || write.kind === "archive") {
			const { state } = write.saved.goal;
			setOpen((was) => ({ ...was, [state]: true }));
		}
	};
	const { reopen, ...reopening } = useReopenGoal({
		list,
		onSaved: confirmed,
		onLimit: openLimit,
		onFailed: (goal, message) => notices.fail(goal.id, message),
	});
	const actions: GoalActions = {
		onAddMoney: (goal) => setDialog({ kind: "add", goal }),
		onTakeOut: (goal) => setDialog({ kind: "take-out", goal }),
		onEdit: edit,
		onComplete: end("completed"),
		onArchive: end("archived"),
		onReopen: reopen,
		onDelete: (goal) => setDialog({ kind: "delete", goal }),
		onChoose: chooseGoals,
	};
	useGoalShortcuts({
		goal: list?.items.find((goal) => goal.id === selected) ?? null,
		isCovered:
			dialog !== null
			|| limit !== null
			|| notices.conflict !== null
			|| reopening.conflict !== null,
		onAddMoney: actions.onAddMoney,
		onTakeOut: actions.onTakeOut,
		onEdit: (goal) => edit(goal, false),
		onDelete: actions.onDelete,
		onClear: close,
	});

	// The notice shows in the panel while its Goal is selected, else above the list (BR-F06-31).
	const { notice } = notices;
	const isInPanel =
		notice !== null && notice.goalId !== null && notice.goalId === selected;
	const noticeNode = notice && (
		<UndoNotice
			text={notice.failure ?? notice.text}
			isFailure={notice.failure !== null}
			isPending={notices.isUndoing}
			{...(notice.undo ? { onUndo: notices.undo } : {})}
			onDismiss={notices.dismiss}
		/>
	);
	const noticeAbove = isInPanel ? null : noticeNode;
	// With no Goal of its own, Share out and Delete leave the focus to New Goal.
	const about =
		notice && notice.goalId === null ?
			""
		:	(notice?.goalId ?? dialog?.goal?.id ?? null);
	const lostRow = about === null ? null : rowSelector(about);
	useLostFocus(
		column,
		`${dialog !== null} ${over !== null} ${limit !== null} ${notice?.id} ${notice?.failure}`,
		lostRow,
		dialog?.kind === "form" ? anchor : null,
	);

	const body = () => {
		if (list && !isEmpty)
			return (
				<>
					<GoalsLockNotice
						summary={list.summary}
						onChoose={() => chooseGoals(null)}
					/>
					<GoalsSummary
						list={list}
						formats={locale}
						onShareOut={() => setDialog({ kind: "share", goal: null })}
					/>
					{noticeAbove}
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
						onAdd={() => add()}
						onStatusAction={(goal, action) =>
							action === "complete" ?
								actions.onComplete(goal)
							:	edit(goal, true)
						}
						arrows={arrowsFor(drawerOpen || limit !== null, docked)}
					/>
				</>
			);
		if (list)
			return (
				<>
					{noticeAbove}
					<Section>
						<EmptyState
							title={PAGE_TEXT.emptyTitle}
							body={emptyBody(
								list.summary.unallocatedAllTimeMinor,
								locale,
							)}
							className="pb-6"
						/>
						<GoalIdeas
							summary={list.summary}
							formats={locale}
							onPick={add}
						/>
					</Section>
				</>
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
					onAdd={list ? () => add() : null}
				/>
				{body()}
			</div>
			{list && showPanel && (
				<GoalPanel
					isDocked={docked}
					list={list}
					selected={selected}
					formats={locale}
					notice={
						isInPanel && (
							<div
								key={notice.id}
								ref={reveal}
								className="scroll-mt-16"
							>
								{noticeNode}
							</div>
						)
					}
					actions={actions}
					isReopening={reopening.isPending}
					onClose={close}
				/>
			)}
			{list && dialog && (
				<OpenedDialog
					dialog={dialog}
					firstDayOfWeek={firstDayOfWeek}
					list={list}
					formats={locale}
					onClose={() => setDialog(null)}
					onSaved={confirmed}
					onLimit={() => openLimit(null)}
					onArchiveInstead={actions.onArchive}
				/>
			)}
			{list && over && (
				<EndGoalDialog
					goal={over.goal}
					to={over.to}
					list={list}
					formats={locale}
					onClose={() => setOver(null)}
					onSaved={confirmed}
				/>
			)}
			{list && limit && (
				<LimitPopover
					anchor={anchor}
					list={list}
					reopen={limit.reopen}
					formats={locale}
					onEnd={(goal, to) => {
						setLimit(null);
						const ending: EndDialog = { kind: "end", goal, to };
						if (dialog === null) setDialog(ending);
						else setOver(ending);
					}}
					onClose={() => setLimit(null)}
				/>
			)}
			{notices.conflict && (
				<ConflictDialog
					conflict={notices.conflict}
					formats={locale}
					isPending={notices.isUndoing}
				/>
			)}
			{reopening.conflict && (
				<ConflictDialog
					conflict={reopening.conflict}
					formats={locale}
					isPending={reopening.isPending}
				/>
			)}
		</div>
	);
}

/** The dialog that is open, over the page. */
function OpenedDialog({
	dialog,
	firstDayOfWeek,
	onLimit,
	onArchiveInstead,
	...rest
}: Readonly<
	{
		dialog: OpenDialog;
		firstDayOfWeek: WeekStart;
		onLimit: () => void;
		onArchiveInstead: (goal: GoalItem) => void;
	} & Omit<MoneyDialogProps, "goal">
>) {
	switch (dialog.kind) {
		case "form": {
			const { goal, preset, atDate } = dialog;
			return (
				<GoalFormDialog
					{...rest}
					goal={goal}
					{...(preset ? { preset } : {})}
					atDate={atDate ?? false}
					firstDayOfWeek={firstDayOfWeek}
					onLimit={onLimit}
				/>
			);
		}
		case "add":
			return (
				<AddMoneyDialog
					{...rest}
					goal={dialog.goal}
					firstDayOfWeek={firstDayOfWeek}
				/>
			);
		case "take-out":
			return (
				<TakeOutDialog
					{...rest}
					goal={dialog.goal}
				/>
			);
		case "share":
			return <ShareOutDialog {...rest} />;
		case "choose":
			return (
				<ChooseGoalsDialog
					list={rest.list}
					formats={rest.formats}
					onClose={rest.onClose}
				/>
			);
		case "end":
			return (
				<EndGoalDialog
					{...rest}
					goal={dialog.goal}
					to={dialog.to}
				/>
			);
		case "delete":
			return (
				<DeleteGoalDialog
					{...rest}
					goal={dialog.goal}
					onArchiveInstead={onArchiveInstead}
				/>
			);
	}
}
