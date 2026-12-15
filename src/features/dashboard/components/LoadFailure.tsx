"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { cn } from "@/lib/cn";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { FAILURE_TEXT, PAGE_TEXT } from "../lib/messages";

export type LoadFailureProps = {
	/** There is no connection and nothing saved to show: it says so, with no Retry, since it
	 * loads by itself when the connection returns. Otherwise the read failed. */
	offline?: boolean;
	/** What Retry does. */
	onRetry: () => void;
	className?: string;
};

/**
 * What stands in for a widget, or the summary, whose month could not be shown (BR-F08-33,
 * D-656): centered in its box, never in a corner, with "This could not be loaded.", a line of
 * what to do and Retry; or, offline with nothing saved, "You're offline." and why. Retry asks
 * for the one dashboard read again, which refreshes every widget.
 */
export function LoadFailure({
	offline = false,
	onRetry,
	className,
}: Readonly<LoadFailureProps>) {
	return (
		<div
			className={cn(
				"flex h-full min-h-40 items-center justify-center",
				className,
			)}
		>
			{offline ?
				<EmptyState
					title={FAILURE_TEXT.offlineTitle}
					body={FAILURE_TEXT.offlineBody}
					className="py-4"
				/>
			:	<EmptyState
					title={DASHBOARD_MESSAGES.widgetFailed}
					body={FAILURE_TEXT.failedBody}
					action={PAGE_TEXT.retry}
					onAction={onRetry}
					className="py-4"
				/>
			}
		</div>
	);
}
