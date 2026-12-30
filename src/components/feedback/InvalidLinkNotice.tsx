"use client";

import { Banner } from "@/components/feedback/Banner";

/** What a page says when it dropped a link's invalid parameters (FIL-5). */
export const INVALID_LINK_TEXT =
	"Some filters in this link weren't valid and were removed.";

/** The page's title takes the focus, since Dismiss goes with the notice (NFR-13, D-716). */
function focusTitle() {
	const title = document.querySelector("h1");
	if (title === null) return;
	title.tabIndex = -1;
	title.focus();
}

export type InvalidLinkNoticeProps = { onDismiss: () => void };

/** The notice under a page's header after it dropped the invalid parts of a link (FIL-5):
 * "Some filters in this link weren't valid and were removed." with Dismiss. The Transactions,
 * Budgets and Dashboard pages show it the same way. */
export function InvalidLinkNotice({ onDismiss }: Readonly<InvalidLinkNoticeProps>) {
	return (
		<Banner
			kind="info"
			action="Dismiss"
			className="rounded-section border"
			onAction={() => {
				focusTitle();
				onDismiss();
			}}
		>
			{INVALID_LINK_TEXT}
		</Banner>
	);
}
