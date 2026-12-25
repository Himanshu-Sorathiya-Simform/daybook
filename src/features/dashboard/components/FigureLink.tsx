"use client";

import type { ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components";

import { cn } from "@/lib/cn";

export type FigureLinkProps = {
	href: string;
	/** What a screen reader reads: the figure, then where the link goes. It starts with the
	 * visible text, so the name still contains what is shown. */
	label: string;
	children: ReactNode;
	className?: string;
};

/** A figure that opens the Transactions behind it (BR-F08-08): the figure itself, with no
 * underline, since it is the page's own number; hover and the focus ring show it acts. */
export function FigureLink({
	href,
	label,
	children,
	className,
}: Readonly<FigureLinkProps>) {
	return (
		<AriaLink
			href={href}
			aria-label={label}
			className={cn(
				"rounded-control focus-visible:focus-ring cursor-pointer outline-none",
				"hover:underline hover:decoration-2 hover:underline-offset-4",
				className,
			)}
		>
			{children}
		</AriaLink>
	);
}
