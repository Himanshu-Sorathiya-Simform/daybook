"use client";

import { type AnyFieldApi, revalidateLogic, useForm } from "@tanstack/react-form";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/actions/Button";
import { FormAlert } from "@/components/feedback/FormAlert";
import { OfflineNote } from "@/components/feedback/OfflineNote";
import { TextInput } from "@/components/forms/TextInput";
import { Dialog } from "@/components/surfaces/Dialog";
import { useFocusFirstInvalid } from "@/hooks/useFocusFirstInvalid";
import { useOnce } from "@/hooks/useOnce";

/** What checking a typed name gives: the name to save, trimmed, or the message to show. */
export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/**
 * What saving a name answers: nothing, and the dialog closes; `"stay"`, and it stays as it is,
 * for a failure the caller has already shown; `{ field }`, a refusal of the name itself, shown
 * under the field; or `{ alert }`, a refusal of the save, shown in the dialog.
 */
export type RenameResult = void | "stay" | { field: string } | { alert: string };

export type RenameDialogProps = {
	/** The dialog's name and its form's, "Rename view". */
	title: string;
	/** The name now. Saving it unchanged closes the dialog and saves nothing. */
	name: string;
	/** The rules a typed name must meet: on Save, then on each change. */
	check: (text: string) => NameCheck;
	/** Saves a checked name. It is called once per press, however fast the presses come. */
	onSave: (name: string) => Promise<RenameResult> | RenameResult;
	onClose: () => void;
	/** The save is out, for a caller that keeps its own state. */
	isPending?: boolean;
	/** Offline, Save is disabled, with `offlineNote` in the dialog. */
	isOffline?: boolean;
	offlineNote?: string;
	className?: string;
};

/**
 * Rename (BR-F03-69, BR-F08-28): a dialog with the one text field, the name. Save checks the
 * name, then on each change, and hands it to `onSave`; the same name closes it with no save. A
 * refusal of the name shows under the field and a refusal of the save shows in the dialog, and
 * typing takes either away. Only one save is out at a time, Enter included (D-615). It is a
 * TanStack Form, since a field that one action submits is a form (D-169).
 */
export function RenameDialog({
	title,
	name,
	check,
	onSave,
	onClose,
	isPending = false,
	isOffline = false,
	offlineNote,
	className,
}: Readonly<RenameDialogProps>) {
	const [server, setServer] = useState<string | null>(null);
	const [failure, setFailure] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const formRef = useRef<HTMLFormElement>(null);
	const focusInvalid = useFocusFirstInvalid(formRef);
	const busy = isPending || saving;
	const sending = useOnce();

	// A refused name takes focus once the field is enabled again: while a save is out the
	// field is disabled and cannot take it.
	useEffect(() => {
		if (server !== null && !busy) focusInvalid();
	}, [server, busy, focusInvalid]);

	const form = useForm({
		defaultValues: { name },
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: ({ value }) => {
				const checked = check(value.name);
				return checked.ok ? undefined : (
						{ fields: { name: checked.message } }
					);
			},
		},
		onSubmitInvalid: focusInvalid,
		onSubmit: async ({ value }) => {
			const checked = check(value.name);
			if (!checked.ok) return;
			if (checked.name === name) {
				onClose();
				return;
			}
			// A second press, Enter included, saves nothing while the first is out.
			const request = sending.run(async () => onSave(checked.name));
			if (request === null) return;
			setServer(null);
			setFailure(null);
			setSaving(true);
			try {
				const result = await request;
				if (result === "stay") return;
				if (result && "field" in result) {
					setServer(result.field);
				} else if (result && "alert" in result) {
					setFailure(result.alert);
				} else {
					onClose();
				}
			} finally {
				setSaving(false);
			}
		},
	});

	const save = () => {
		if (busy || isOffline) return;
		void form.handleSubmit();
	};

	const messageOf = (field: AnyFieldApi): string | undefined =>
		server ?? (field.state.meta.errors as (string | undefined)[])[0];

	return (
		<Dialog
			title={title}
			size="sm"
			isOpen
			// It only ever reports closing.
			onOpenChange={onClose}
			isPending={busy}
			footer={
				<>
					<span className="flex-1" />
					<Button
						variant="secondary"
						isDisabled={busy}
						onPress={onClose}
					>
						Cancel
					</Button>
					<Button
						isDisabled={isOffline}
						isPending={busy}
						onPress={save}
					>
						Save
					</Button>
				</>
			}
			{...(className ? { className } : {})}
		>
			<form
				ref={formRef}
				noValidate
				aria-label={title}
				className="flex flex-col gap-3.5"
				onSubmit={(event) => {
					event.preventDefault();
					save();
				}}
			>
				{isOffline && offlineNote && (
					<OfflineNote>{offlineNote}</OfflineNote>
				)}
				{failure && <FormAlert>{failure}</FormAlert>}
				<form.Field name="name">
					{(field) => (
						<TextInput
							label="Name"
							name="name"
							autoFocus
							value={field.state.value}
							onChange={(text) => {
								field.handleChange(text);
								setServer(null);
								setFailure(null);
							}}
							error={messageOf(field)}
							isDisabled={busy}
						/>
					)}
				</form.Field>
			</form>
		</Dialog>
	);
}
