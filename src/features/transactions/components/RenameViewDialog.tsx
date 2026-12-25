"use client";

import { RenameDialog, type RenameResult } from "@/components/surfaces/RenameDialog";
import { showToast } from "@/components/feedback/showToast";
import { uuidV7 } from "@/lib/ids";
import type { SavedView } from "@/lib/transactions/views";
import { useEditView } from "../hooks/useEditView";
import { VIEW_TEXT } from "../lib/messages";
import { checkViewName } from "../lib/saved-views";
import { readViewError } from "../lib/write-errors";

export type RenameViewDialogProps = {
	/** The view as the list holds it now, so a Save after a reload uses its new version. */
	view: SavedView;
	/** The names of the user's other views, which this one can't take (BR-F03-63). */
	others: readonly string[];
	onClose: () => void;
	isOffline: boolean;
	className?: string;
};

/**
 * Rename (BR-F03-69): the shared rename dialog with this feature's rules and write. Save checks
 * the name against the user's other views, then sends `{ name }` at the view's version with a
 * new key per press, then "View renamed." The same name closes it with no request. A name the
 * server refuses shows under the field; a 409 shows "This view changed on another device. Try
 * again." in the dialog, so the next Save uses the reloaded version; a 404 closes it with "This
 * view was deleted on another device." Offline, Save is disabled with "You are offline. Connect
 * to save." (BR-F03-63).
 */
export function RenameViewDialog({
	view,
	others,
	onClose,
	isOffline,
	className,
}: Readonly<RenameViewDialogProps>) {
	const edit = useEditView();

	const save = async (name: string): Promise<RenameResult> => {
		try {
			await edit.mutateAsync({
				id: view.id,
				version: view.version,
				changes: { name },
				idempotencyKey: uuidV7(),
			});
		} catch (error) {
			const outcome = readViewError(error);
			if (outcome.kind === "handled") return "stay";
			if (outcome.kind === "gone") {
				showToast(outcome.message, { tone: "error" });
				return;
			}
			if (outcome.kind === "name") return { field: outcome.message };
			return { alert: outcome.message };
		}
		showToast(VIEW_TEXT.renamed);
	};

	return (
		<RenameDialog
			title={VIEW_TEXT.renameTitle}
			name={view.name}
			check={(text) => checkViewName(text, others)}
			onSave={save}
			onClose={onClose}
			isPending={edit.isPending}
			isOffline={isOffline}
			offlineNote={VIEW_TEXT.offline}
			{...(className ? { className } : {})}
		/>
	);
}
