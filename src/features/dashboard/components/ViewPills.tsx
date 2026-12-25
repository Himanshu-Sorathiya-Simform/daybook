"use client";

import { LayoutGrid, Plus } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button as AriaButton } from "react-aria-components";

import { Button } from "@/components/actions/Button";
import { PillGroup } from "@/components/actions/PillGroup";
import { cn } from "@/lib/cn";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { VIEW_TEXT } from "../lib/messages";

export type ViewPillsProps = {
	/** Overview first, then the user's own views in order of creation (BR-F08-27). */
	pills: readonly { id: string; name: string }[];
	selectedId: string;
	/** Customize is open: its button gives way to the bar. */
	editing: boolean;
	/** The view shown is one of the user's own, which Customize can edit. Overview has nothing
	 * to edit: New view is how the user makes a view of their own (BR-F08-25). */
	canCustomize: boolean;
	/** Shows a view, and ends Customize. */
	onSelect: (id: string) => void;
	onCustomize: () => void;
	/** Makes a view of the user's own, from Overview's widgets, and opens it in Customize. */
	onNewView: () => void;
	/** The user has all the views they may have (5): New view rests, and the reason shows under
	 * the pills (BR-F08-25, D-663). */
	atLimit: boolean;
	/** There is no connection: views are saved online only, so Customize and New view rest, with
	 * the reason under the pills (BR-F08-22, D-667). */
	offline: boolean;
	/** Changes when focus should return, after Done, Cancel and Delete have taken the Customize
	 * button away and given it back, or when Overview shows and only New view is left. */
	returnFocus: number;
	className?: string;
};

/** The reason New view rests that shows under the pills, or `null`. */
function restingReason(
	editing: boolean,
	atLimit: boolean,
	offline: boolean,
): string | null {
	if (offline && !editing) return DASHBOARD_MESSAGES.offlineSave;
	return atLimit ? DASHBOARD_MESSAGES.tooManyViews : null;
}

/**
 * The view pills above the grid (BR-F08-27): Overview and the user's own views, the shown one
 * filled, then "+ New view", the dashed pill that makes a view of the user's own, as Transactions'
 * "+ Save view" does. Customize ends the row, for the user's own view that is shown; it is not
 * there on Overview, which has nothing to edit, nor while Customize is open. The pills are the
 * same group Transactions' saved views use.
 */
export function ViewPills({
	pills,
	selectedId,
	editing,
	canCustomize,
	onSelect,
	onCustomize,
	onNewView,
	atLimit,
	offline,
	returnFocus,
	className,
}: Readonly<ViewPillsProps>) {
	const reason = useId();
	// While Customize is open the pills and New view rest: it ends with Done or Cancel, so a
	// view is never left half edited (D-661). New view also rests at the limit, and offline. The
	// bar says why offline while it is open, so the reason shows here only when it is not.
	const newViewResting = editing || atLimit || offline;
	const reasonText = restingReason(editing, atLimit, offline);
	const customize = useRef<HTMLDivElement>(null);
	const newView = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (returnFocus === 0) return;
		(customize.current?.querySelector("button") ?? newView.current)?.focus();
	}, [returnFocus]);

	return (
		<div className={cn("flex flex-wrap items-center gap-1.5", className)}>
			<PillGroup
				label={VIEW_TEXT.viewsLabel}
				selectedKey={selectedId}
				items={pills.map((pill) => ({ id: pill.id, label: pill.name }))}
				onSelect={onSelect}
				isDisabled={editing}
			/>
			<AriaButton
				ref={newView}
				// Resting is shown, not made unreachable: a screen reader still finds it, with the
				// reason that is on the page.
				{...(newViewResting ? { "aria-disabled": true } : {})}
				{...(reasonText ? { "aria-describedby": reason } : {})}
				{...(newViewResting ? {} : { onPress: onNewView })}
				className={cn(
					"text-label border-edge text-ink-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-dashed bg-transparent px-3 whitespace-nowrap max-md:min-h-11",
					"hover:bg-soft transition-colors duration-(--dur-fast) ease-out",
					"aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:hover:bg-transparent",
				)}
			>
				<Plus
					aria-hidden="true"
					className="size-3.75 shrink-0"
				/>
				{VIEW_TEXT.newView}
			</AriaButton>
			<span className="flex-1" />
			{!editing && canCustomize && (
				<div ref={customize}>
					<Button
						variant="secondary"
						size="sm"
						icon={LayoutGrid}
						isDisabled={offline}
						{...(offline ? { "aria-describedby": reason } : {})}
						onPress={onCustomize}
					>
						{VIEW_TEXT.customize}
					</Button>
				</div>
			)}
			{reasonText && (
				<p
					id={reason}
					className="text-caption text-ink-2 basis-full"
				>
					{reasonText}
				</p>
			)}
		</div>
	);
}
