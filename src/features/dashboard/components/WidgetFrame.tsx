"use client";

import type { ReactNode } from "react";

import { Section } from "@/components/surfaces/Section";
import { cn } from "@/lib/cn";

export type WidgetFrameProps = {
	title: string;
	/** The one text action in the heading row, such as "View all". */
	action?: ReactNode;
	/** An element after the title, such as `<Badge>Simulated</Badge>`. */
	badge?: ReactNode;
	children: ReactNode;
	className?: string;
};

/**
 * What every widget sits in (BR-F08-33, D-644): a `Section` as tall as the box the grid gives it
 * (the registry's reserved height), with its title and action, and a body that scrolls inside it
 * when the content is taller than the box, so nothing is cut off and nothing makes the grid
 * move. `DashboardWidget` wraps each widget, frame and all, in the boundary that lets one fail
 * alone.
 */
export function WidgetFrame({
	title,
	action,
	badge,
	children,
	className,
}: Readonly<WidgetFrameProps>) {
	return (
		<Section
			title={title}
			{...(action ? { action } : {})}
			{...(badge ? { badge } : {})}
			className={cn("flex h-full flex-col overflow-hidden", className)}
		>
			<div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
				{children}
			</div>
		</Section>
	);
}
