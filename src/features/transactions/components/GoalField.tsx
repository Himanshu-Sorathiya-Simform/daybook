"use client";

import type { ReactNode } from "react";

import { RetryLine } from "@/components/feedback/RetryLine";
import { Skeleton } from "@/components/feedback/Skeleton";
import { TextLink } from "@/components/navigation/TextLink";
import { ENTRY_TEXT } from "../lib/entry";
import { GoalPicker, type GoalPickerProps } from "./GoalPicker";

/** The Goals page, where a first Goal is made. */
const GOALS_HREF = "/goals";

export type GoalFieldProps = Omit<GoalPickerProps, "choices" | "className"> & {
	/** The Goals to choose from, or `undefined` while they are not known. */
	choices: GoalPickerProps["choices"] | undefined;
	/** Whether they are still being read; without choices and not loading, the read failed. */
	isLoading: boolean;
	/** Reads them again. Left out offline, where they are read once the connection is back. */
	onRetry?: (() => void) | undefined;
	/** "Create a Goal first" is followed: the dialog closes. */
	onFollow: () => void;
};

/**
 * The entry dialog's Goal (BR-F03-51): the picker, or what stands in its place: a skeleton while
 * the Goals load, "Goals could not be loaded." with Retry, or "Create a Goal first" when there is
 * none to choose.
 */
export function GoalField({
	choices,
	isLoading,
	onRetry,
	onFollow,
	error,
	...picker
}: Readonly<GoalFieldProps>) {
	if (choices && choices.length > 0) {
		return (
			<GoalPicker
				{...picker}
				choices={choices}
				error={error}
			/>
		);
	}
	let state: ReactNode;
	if (choices) {
		state = (
			<TextLink
				href={GOALS_HREF}
				onFollow={onFollow}
				className="text-body self-start"
			>
				{ENTRY_TEXT.goalFirst}
			</TextLink>
		);
	} else if (isLoading) {
		state = (
			<div
				role="status"
				aria-busy="true"
				aria-label={ENTRY_TEXT.goalsLoading}
				className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-1.5"
			>
				<Skeleton className="rounded-control h-14.5" />
				<Skeleton className="rounded-control h-14.5" />
			</div>
		);
	} else if (onRetry) {
		state = (
			<RetryLine
				message={ENTRY_TEXT.goalsFailed}
				retryLabel={ENTRY_TEXT.goalsRetry}
				onRetry={onRetry}
			/>
		);
	} else {
		state = <p className="text-body text-ink-2">{ENTRY_TEXT.goalsFailed}</p>;
	}
	return (
		<fieldset
			aria-label={ENTRY_TEXT.goal}
			className="flex min-w-0 flex-col gap-1.25"
		>
			<span
				aria-hidden="true"
				className="text-caption text-ink font-semibold"
			>
				{ENTRY_TEXT.goal}
			</span>
			{state}
			{error && (
				<p
					role="alert"
					className="text-caption text-neg font-medium"
				>
					{error}
				</p>
			)}
		</fieldset>
	);
}
