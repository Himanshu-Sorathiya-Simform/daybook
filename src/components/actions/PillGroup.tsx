"use client";

import type { ReactNode } from "react";
import {
	ToggleButton as AriaToggleButton,
	ToggleButtonGroup as AriaToggleButtonGroup,
} from "react-aria-components";

import { cn } from "@/lib/cn";

export type PillGroupItem = {
	id: string;
	/** What the pill shows, usually the view's name. */
	label: ReactNode;
};

export type PillGroupProps = {
	/** The group's name for a screen reader, "Saved views". */
	label: string;
	items: readonly PillGroupItem[];
	/** The selected pill's id, or `null` while none is known. */
	selectedKey: string | null;
	/** Called with the id of the pill chosen. React Aria also reports a press on the selected
	 * pill, as choosing it again, so the caller decides whether that changes anything. */
	onSelect: (id: string) => void;
	/** The pills rest: they are shown, take no press and are dimmed, for a moment when the
	 * choice must wait, such as while a view is being edited. */
	isDisabled?: boolean;
	className?: string;
};

const PILL = cn(
	"text-label h-8 cursor-pointer rounded-full border px-3.25 whitespace-nowrap max-md:min-h-11",
	"transition-colors duration-(--dur-fast) ease-out",
	"border-line-strong bg-page text-ink hover:bg-soft",
	"selected:border-ink selected:bg-ink selected:text-page selected:hover:bg-ink",
	"disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-page selected:disabled:hover:bg-ink",
);

/**
 * A row of pills, one of them selected, the way the saved views of Transactions and the views
 * of the Dashboard are chosen: the selected pill is filled, and one always stays selected.
 */
export function PillGroup({
	label,
	items,
	selectedKey,
	onSelect,
	isDisabled = false,
	className,
}: Readonly<PillGroupProps>) {
	return (
		<AriaToggleButtonGroup
			aria-label={label}
			selectionMode="single"
			disallowEmptySelection
			isDisabled={isDisabled}
			selectedKeys={selectedKey === null ? [] : [selectedKey]}
			onSelectionChange={(keys) => {
				const key = [...keys][0];
				if (typeof key === "string") onSelect(key);
			}}
			className={cn("flex flex-wrap items-center gap-1.5", className)}
		>
			{items.map((item) => (
				<AriaToggleButton
					key={item.id}
					id={item.id}
					className={PILL}
				>
					{item.label}
				</AriaToggleButton>
			))}
		</AriaToggleButtonGroup>
	);
}
