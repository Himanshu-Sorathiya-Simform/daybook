"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button as AriaButton } from "react-aria-components";

import { Button } from "@/components/actions/Button";
import { ConfirmDialog } from "@/components/surfaces/ConfirmDialog";
import { RenameDialog } from "@/components/surfaces/RenameDialog";
import { cn } from "@/lib/cn";
import {
	DASHBOARD_MESSAGES,
	DELETE_VIEW_TEXT,
	deleteViewTitle,
} from "@/lib/dashboard/messages";
import { checkViewName } from "@/lib/dashboard/schemas";
import { addChip, editingName, VIEW_TEXT } from "../lib/messages";

export type CustomizeBarProps = {
	/** The name of the view being edited. */
	name: string;
	/** The widgets the view hides, which chips bring back (BR-F08-25). */
	hidden: readonly { id: string; title: string }[];
	onShow: (id: string) => void;
	onRename: (name: string) => void;
	onDelete: () => void;
	onReset: () => void;
	/** Puts the view back as it was when Customize opened, or discards a view just made. */
	onCancel: () => void;
	onDone: () => void;
	/** There is no connection: every control but Done rests, and the line says why (BR-F08-22,
	 * D-667). */
	offline: boolean;
	/** Changes when focus goes to the bar's title, after a widget's Hide took its own button away
	 * (D-669). */
	focusTitle: number;
	className?: string;
};

/** Which dialog is open. */
type Dialog = "rename" | "delete" | "reset" | null;

/**
 * Customize mode's bar (BR-F08-25, BR-F08-21, BR-F08-28): "Editing “<name>”" and the hint, a
 * "+ <widget>" chip for each hidden widget, Rename, Delete, Reset to default, Cancel and Done. Rename is
 * the same dialog Transactions' views use, with the name rule of BR-F08-23; Delete and Reset ask
 * first. Focus starts on the bar's title, since the Customize button it replaces is gone, and
 * returns there when a chip is pressed and leaves the row, and when a widget is hidden.
 */
export function CustomizeBar({
	name,
	hidden,
	onShow,
	onRename,
	onDelete,
	onReset,
	onCancel,
	onDone,
	offline,
	focusTitle,
	className,
}: Readonly<CustomizeBarProps>) {
	const [dialog, setDialog] = useState<Dialog>(null);
	const titleId = useId();
	const title = useRef<HTMLElement>(null);
	// On opening, and again each time `focusTitle` changes.
	useEffect(() => title.current?.focus(), [focusTitle]);

	return (
		<section
			aria-labelledby={titleId}
			className={cn(
				"bg-soft border-line rounded-card z-30 flex flex-wrap items-center gap-2.5 border px-3.5 py-2.5 md:sticky md:top-2",
				className,
			)}
		>
			<div className="flex min-w-60 flex-1 flex-col gap-0.5">
				<b
					id={titleId}
					ref={title}
					tabIndex={-1}
					className="text-label focus-visible:focus-ring rounded-control self-start font-semibold outline-none"
				>
					{editingName(name)}
				</b>
				<p className="text-caption text-ink-2">
					{offline ?
						DASHBOARD_MESSAGES.offlineSave
					:	<>
							<span>{VIEW_TEXT.hint}</span>{" "}
							<span>{VIEW_TEXT.leave}</span>
						</>
					}
				</p>
			</div>
			{hidden.map((widget) => (
				<AriaButton
					key={widget.id}
					isDisabled={offline}
					onPress={() => {
						onShow(widget.id);
						title.current?.focus();
					}}
					className={cn(
						"text-caption border-edge bg-page text-ink inline-flex h-7 cursor-pointer items-center rounded-full border-[1.5px] border-dashed px-2.5 font-medium whitespace-nowrap max-md:min-h-11",
						"hover:bg-soft transition-colors duration-(--dur-fast) ease-out",
						"disabled:hover:bg-page disabled:cursor-not-allowed disabled:opacity-55",
					)}
				>
					{addChip(widget.title)}
				</AriaButton>
			))}
			<Button
				variant="ghost"
				size="sm"
				isDisabled={offline}
				onPress={() => setDialog("rename")}
			>
				{VIEW_TEXT.rename}
			</Button>
			<Button
				variant="danger"
				size="sm"
				isDisabled={offline}
				onPress={() => setDialog("delete")}
			>
				{VIEW_TEXT.delete}
			</Button>
			<Button
				variant="ghost"
				size="sm"
				isDisabled={offline}
				onPress={() => setDialog("reset")}
			>
				{VIEW_TEXT.reset}
			</Button>
			<Button
				variant="secondary"
				size="sm"
				isDisabled={offline}
				onPress={onCancel}
			>
				{VIEW_TEXT.cancel}
			</Button>
			<Button
				size="sm"
				onPress={onDone}
			>
				{VIEW_TEXT.done}
			</Button>
			{dialog === "rename" && (
				<RenameDialog
					title={VIEW_TEXT.renameTitle}
					name={name}
					check={checkViewName}
					onSave={onRename}
					onClose={() => setDialog(null)}
				/>
			)}
			<ConfirmDialog
				title={deleteViewTitle(name)}
				isOpen={dialog === "delete"}
				onOpenChange={(isOpen) => {
					if (!isOpen) setDialog(null);
				}}
				confirmLabel={VIEW_TEXT.deleteConfirm}
				onConfirm={() => {
					setDialog(null);
					onDelete();
				}}
			>
				{DELETE_VIEW_TEXT}
			</ConfirmDialog>
			<ConfirmDialog
				title={DASHBOARD_MESSAGES.resetConfirm}
				isOpen={dialog === "reset"}
				onOpenChange={(isOpen) => {
					if (!isOpen) setDialog(null);
				}}
				confirmLabel={VIEW_TEXT.resetConfirm}
				onConfirm={() => {
					setDialog(null);
					onReset();
				}}
			/>
		</section>
	);
}
