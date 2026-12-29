"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import {
	Button as AriaButton,
	Disclosure as AriaDisclosure,
	DisclosurePanel as AriaDisclosurePanel,
} from "react-aria-components";

import { cn } from "@/lib/cn";

export type DisclosureGroupProps = {
	/** The group's header, "Ended · 8". */
	label: string;
	/** A quieter word or figure at the end of the header, such as "Newest first". */
	aside?: ReactNode;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	/** The rows. They stay in the page, hidden, while the group is closed. */
	children: ReactNode;
};

/** A group of a list that stays collapsed until its header is pressed. */
export function DisclosureGroup({
	label,
	aside,
	isOpen,
	onOpenChange,
	children,
}: Readonly<DisclosureGroupProps>) {
	return (
		<AriaDisclosure
			isExpanded={isOpen}
			onExpandedChange={onOpenChange}
		>
			<AriaButton
				slot="trigger"
				className="text-caption text-ink-2 focus-visible:focus-ring rounded-control flex w-full cursor-pointer items-center gap-1.5 pt-4 pb-1.5 text-left font-semibold outline-none max-md:min-h-11"
			>
				<ChevronRight
					aria-hidden="true"
					className={cn(
						"size-3.5 shrink-0 transition-transform duration-(--dur-fast) ease-out",
						isOpen && "rotate-90",
					)}
				/>
				<span className="flex-1">{label}</span>
				{aside && (
					<>
						{/* A space keeps the two apart when read. */}{" "}
						<span className="text-ink-3 figures font-normal">
							{aside}
						</span>
					</>
				)}
			</AriaButton>
			<AriaDisclosurePanel>{children}</AriaDisclosurePanel>
		</AriaDisclosure>
	);
}
