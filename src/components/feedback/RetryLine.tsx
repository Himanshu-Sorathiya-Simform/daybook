"use client";

import { Button } from "@/components/actions/Button";

export type RetryLineProps = {
	/** What is missing: "Charges could not be loaded." */
	message: string;
	retryLabel: string;
	onRetry: () => void;
};

/** A part of a page could not load: the line, read out as an alert, and a button that asks
 * again. */
export function RetryLine({
	message,
	retryLabel,
	onRetry,
}: Readonly<RetryLineProps>) {
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
			<p
				role="alert"
				className="text-body text-ink-2"
			>
				{message}
			</p>
			<Button
				size="sm"
				variant="row"
				onPress={onRetry}
			>
				{retryLabel}
			</Button>
		</div>
	);
}
