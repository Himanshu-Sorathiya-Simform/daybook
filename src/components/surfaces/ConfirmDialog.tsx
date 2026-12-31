"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/actions/Button";
import { Dialog, FOOTER_BUTTON } from "@/components/surfaces/Dialog";

export type ConfirmDialogProps = {
	/** The question, "Discard changes?" or "Delete this view?". It names the dialog. */
	title: string;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	/** What happens if the user confirms, "What you've typed here won't be saved." */
	children?: ReactNode;
	/** The confirm button's words, "Discard" or "Delete": a verb, never "OK". */
	confirmLabel: string;
	onConfirm: () => void;
	/** The cancel button's words, "Keep editing". "Cancel" by default. */
	cancelLabel?: string;
	/** `danger` for an action that loses data; `primary` for any other. */
	tone?: "danger" | "primary";
	/** Whether the confirm button rests, such as offline before M5; Cancel still works. */
	isConfirmDisabled?: boolean;
	/** While the confirmed action runs: the confirm button shows a spinner and takes no second
	 * press, and Escape, Cancel and Close wait. */
	isPending?: boolean;
	className?: string;
};

/**
 * A confirmation that needs an answer: an alert dialog with the question, what it means, Cancel
 * and the action. Focus starts on Cancel, so Enter never confirms by accident. The caller
 * closes it, after `onConfirm` or once the action has finished.
 */
export function ConfirmDialog({
	title,
	isOpen,
	onOpenChange,
	children,
	confirmLabel,
	onConfirm,
	cancelLabel = "Cancel",
	tone = "danger",
	isConfirmDisabled = false,
	isPending = false,
	className,
}: Readonly<ConfirmDialogProps>) {
	return (
		<Dialog
			title={title}
			role="alertdialog"
			size="sm"
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			isPending={isPending}
			footer={
				<>
					<span className="flex-1" />
					<Button
						variant="secondary"
						className={FOOTER_BUTTON}
						autoFocus
						isDisabled={isPending}
						onPress={() => onOpenChange(false)}
					>
						{cancelLabel}
					</Button>
					<Button
						variant={tone}
						className={FOOTER_BUTTON}
						isDisabled={isConfirmDisabled}
						isPending={isPending}
						onPress={onConfirm}
					>
						{confirmLabel}
					</Button>
				</>
			}
			{...(className ? { className } : {})}
		>
			{children && <div className="text-body text-ink-2">{children}</div>}
		</Dialog>
	);
}
