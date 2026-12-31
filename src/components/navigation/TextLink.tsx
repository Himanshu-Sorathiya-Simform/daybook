"use client";

import type { ReactNode } from "react";
import {
	Link as AriaLink,
	type LinkProps as AriaLinkProps,
} from "react-aria-components";

import { cn } from "@/lib/cn";

export type TextLinkProps = Omit<
	AriaLinkProps,
	"className" | "style" | "children"
> & {
	href: string;
	children: ReactNode;
	/** The link is followed here, not opened in a new tab or window: a dialog that holds it closes,
	 * since the page changes under it. */
	onFollow?: () => void;
	className?: string;
};

/** A link inside running text, such as "Already have an account? Log in". Underlined, so it is
 * told apart from the words around it by more than colour. */
export function TextLink({
	children,
	onFollow,
	onPress,
	className,
	...rest
}: Readonly<TextLinkProps>) {
	return (
		<AriaLink
			{...rest}
			onPress={(event) => {
				onPress?.(event);
				const { ctrlKey, metaKey, shiftKey, altKey } = event;
				if (!ctrlKey && !metaKey && !shiftKey && !altKey) onFollow?.();
			}}
			className={cn(
				"text-accent cursor-pointer font-semibold underline underline-offset-2",
				"hover:decoration-2",
				className,
			)}
		>
			{children}
		</AriaLink>
	);
}
