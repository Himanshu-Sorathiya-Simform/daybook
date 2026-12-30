"use client";

import { type ReactNode, type Ref, useId } from "react";

import { Button, type ButtonProps } from "@/components/actions/Button";
import { FormAlert } from "@/components/feedback/FormAlert";
import { OfflineNote } from "@/components/feedback/OfflineNote";
import {
	Dialog,
	type DialogProps,
	FOOTER_BUTTON,
} from "@/components/surfaces/Dialog";
import { useOnline } from "@/hooks/useOnline";
import { cn } from "@/lib/cn";

export type WriteDialogProps = {
	title: string;
	isOpen: boolean;
	onClose: () => void;
	size?: DialogProps["size"];
	/** A write is out: the choices wait, and so does closing. */
	isPending: boolean;
	/** The refusal's line, above the fields. */
	failure: string | null;
	/** The button that closes without a write; phones close with the dialog's own Close. */
	dismissLabel: string;
	confirmLabel: string;
	confirmVariant?: ButtonProps["variant"];
	/** A lesser action at the start of the footer, such as "Clear amounts". */
	footerStart?: ReactNode;
	/** The write can go once online: the dialog has what it needs. */
	isReady: boolean;
	onConfirm: () => void;
	/** The note above the fields while offline: "You are offline. Connect to save." */
	offlineNote: string;
	formRef?: Ref<HTMLFormElement>;
	children: ReactNode;
};

/**
 * The frame of a dialog that sends one write: the title, a form named after it
 * whose Enter confirms, the offline note and the refusal's line above the fields, and a footer
 * with the dismiss button and the confirm button. Confirm waits until the dialog is ready and
 * online; before M5 a write is disabled offline.
 */
export function WriteDialog({
	title,
	isOpen,
	onClose,
	size,
	isPending,
	failure,
	dismissLabel,
	confirmLabel,
	confirmVariant = "primary",
	footerStart,
	isReady,
	onConfirm,
	offlineNote,
	formRef,
	children,
}: Readonly<WriteDialogProps>) {
	const online = useOnline();
	const formId = useId();
	const canSave = online && isReady;
	return (
		<Dialog
			title={title}
			isOpen={isOpen}
			// It only ever reports closing.
			onOpenChange={onClose}
			{...(size ? { size } : {})}
			isPending={isPending}
			footer={
				<>
					{footerStart}
					<span className="flex-1" />
					<Button
						variant="secondary"
						isDisabled={isPending}
						onPress={onClose}
						className={cn(FOOTER_BUTTON, "max-md:hidden")}
					>
						{dismissLabel}
					</Button>
					<Button
						variant={confirmVariant}
						className={FOOTER_BUTTON}
						isDisabled={!canSave}
						isPending={isPending}
						// The footer sits outside the form, so the button names it: pressing it and Enter
						// in any field both submit.
						type="submit"
						form={formId}
					>
						{confirmLabel}
					</Button>
				</>
			}
		>
			<form
				id={formId}
				{...(formRef ? { ref: formRef } : {})}
				noValidate
				aria-label={title}
				className="flex flex-col gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (canSave) onConfirm();
				}}
			>
				{!online && <OfflineNote>{offlineNote}</OfflineNote>}
				{failure && <FormAlert>{failure}</FormAlert>}
				{children}
			</form>
		</Dialog>
	);
}
