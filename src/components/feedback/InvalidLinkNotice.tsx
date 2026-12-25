"use client";

import { Banner } from "@/components/feedback/Banner";

/** What a page says when it dropped a link's invalid parameters (FIL-5). */
export const INVALID_LINK_TEXT =
	"Some filters in this link weren't valid and were removed.";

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
			onAction={onDismiss}
		>
			{INVALID_LINK_TEXT}
		</Banner>
	);
}
