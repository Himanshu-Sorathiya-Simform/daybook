"use client";

import type { ButtonProps } from "react-aria-components";

/** Puts `aria-keyshortcuts` on a React Aria button, which drops it from plain props, through
 * the element it renders (D-674). With no keys, the button renders as usual. */
export const keyShortcutsProps = (
	keys: string | undefined,
): Pick<ButtonProps, "render"> =>
	keys === undefined ?
		{}
	:	{
			render: (props) => (
				<button
					{...(props as React.ComponentProps<"button">)}
					aria-keyshortcuts={keys}
				/>
			),
		};
