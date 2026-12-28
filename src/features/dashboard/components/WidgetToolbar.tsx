"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useCallback, useState } from "react";
import { ToggleButton as AriaToggleButton } from "react-aria-components";
import { useFormatForAria, useHotkey } from "@tanstack/react-hotkeys";

import { IconButton } from "@/components/actions/IconButton";
import { cn } from "@/lib/cn";
import { SIZE_LABELS } from "@/lib/dashboard/messages";
import {
	WIDGET_SIZES,
	type WidgetId,
	type WidgetSize,
	widgetTitle,
} from "@/lib/dashboard/widgets";
import {
	hideButton,
	moveEarlier,
	moveLater,
	sizeButton,
	toolbarLabel,
} from "../lib/messages";

export type WidgetToolbarProps = {
	id: WidgetId;
	/** The widget's size in the view, not its stretched width on screen. */
	size: WidgetSize;
	/** Whether a visible widget comes before it and after it. */
	canMoveEarlier: boolean;
	canMoveLater: boolean;
	onResize: (size: WidgetSize) => void;
	onMove: (direction: -1 | 1) => void;
	onHide: () => void;
	/** There is no connection: the arrangement is not edited, since it could not be saved
	 * (BR-F08-22, D-667). */
	isDisabled?: boolean;
	className?: string;
};

/**
 * A widget's toolbar in Customize mode (BR-F08-25), straddling the widget's top edge, so it
 * covers none of the widget's title or figures, on a phone or over a third of the grid (D-664): the four sizes, the pressed one marked,
 * Move earlier and Move later, disabled at the ends, and Hide. Alt+Up and Alt+Down move the
 * widget too, wherever focus is inside it; at an end the key is left alone.
 */
export function WidgetToolbar({
	id,
	size,
	canMoveEarlier,
	canMoveLater,
	onResize,
	onMove,
	onHide,
	isDisabled = false,
	className,
}: Readonly<WidgetToolbarProps>) {
	const title = widgetTitle(id);
	// The widget's box is the toolbar's parent, whose keys the shortcuts listen on.
	const [box, setBox] = useState<HTMLElement | null>(null);
	// A stable ref, so React does not clear and set the box on every render.
	const attach = useCallback((element: HTMLElement | null) => {
		setBox(element?.closest<HTMLElement>("[data-widget]") ?? null);
	}, []);
	const formatForAria = useFormatForAria();
	useHotkey("Alt+ArrowUp", () => onMove(-1), {
		target: box,
		enabled: canMoveEarlier && !isDisabled,
		meta: { name: "Move the widget earlier", group: "Dashboard" },
	});
	useHotkey("Alt+ArrowDown", () => onMove(1), {
		target: box,
		enabled: canMoveLater && !isDisabled,
		meta: { name: "Move the widget later", group: "Dashboard" },
	});

	return (
		<div
			ref={attach}
			role="toolbar"
			aria-label={toolbarLabel(title)}
			className={cn(
				"border-line bg-page shadow-popover rounded-control absolute -top-5.5 right-3 z-10 flex gap-1 border p-1 group-data-[room]:-top-15",
				className,
			)}
		>
			{WIDGET_SIZES.map((each) => (
				<AriaToggleButton
					key={each}
					aria-label={sizeButton(title, SIZE_LABELS[each])}
					isSelected={size === each}
					isDisabled={isDisabled}
					onChange={() => onResize(each)}
					className={cn(
						"text-caption bg-soft text-ink h-8 min-w-8.5 cursor-pointer rounded-lg px-1 font-semibold max-md:min-h-11",
						"disabled:cursor-not-allowed disabled:opacity-55",
						"hover:bg-line transition-colors duration-(--dur-fast) ease-out",
						"selected:bg-ink selected:text-page selected:hover:bg-ink",
					)}
				>
					{SIZE_LABELS[each]}
				</AriaToggleButton>
			))}
			<IconButton
				icon={ArrowUp}
				label={moveEarlier(title)}
				variant="plain"
				size="sm"
				isDisabled={!canMoveEarlier || isDisabled}
				keyShortcuts={formatForAria("Alt+ArrowUp")}
				onPress={() => onMove(-1)}
			/>
			<IconButton
				icon={ArrowDown}
				label={moveLater(title)}
				variant="plain"
				size="sm"
				isDisabled={!canMoveLater || isDisabled}
				keyShortcuts={formatForAria("Alt+ArrowDown")}
				onPress={() => onMove(1)}
			/>
			<IconButton
				icon={X}
				label={hideButton(title)}
				variant="plain"
				size="sm"
				isDisabled={isDisabled}
				onPress={onHide}
			/>
		</div>
	);
}
