"use client";

import type { ReactNode } from "react";
import {
	FieldError as AriaFieldError,
	Label as AriaLabel,
	Text as AriaText,
} from "react-aria-components";

import { cn } from "@/lib/cn";

export type FieldProps = {
	/** The visible label. Every Daybook field has one; a placeholder is never the label. */
	label: string;
	/** Only for a field in a row whose own text already names it, such as a list of amounts: the
	 * label is read out and not shown. */
	isLabelHidden?: boolean | undefined;
	hint?: string | undefined;
	/** The field's error. It replaces the hint and is read out with the control. Usually text;
	 * it may hold a link that answers it, such as sign-up's "Log in instead.". */
	error?: ReactNode;
	optional?: boolean | undefined;
	/** A running count shown at the end of the label row, for example "31 / 500". */
	counter?: string | undefined;
	/** The control. It sits inside a React Aria field, which links the label, hint and error. */
	children: ReactNode;
	className?: string;
};

/** What shows under the control: the error, else the hint, else nothing. */
function messageOf({
	hint,
	hintId,
	error,
}: Pick<FieldProps, "hint" | "error"> & { hintId: string | undefined }) {
	if (error) {
		return (
			<AriaFieldError className="text-caption text-neg font-medium">
				{error}
			</AriaFieldError>
		);
	}
	if (!hint) return null;
	if (hintId) {
		return (
			<p
				id={hintId}
				className="text-caption text-ink-3"
			>
				{hint}
			</p>
		);
	}
	return (
		<AriaText
			slot="description"
			className="text-caption text-ink-3"
		>
			{hint}
		</AriaText>
	);
}

/**
 * The label above a control, with the hint or error below. It goes inside a React Aria field
 * (TextField, Select, RadioGroup), and that field connects the label and the error to the
 * control. It connects a hint only when the hint is there from the start, so the form components
 * link theirs with `useFieldHint` and give its id here.
 */
export function Field({
	label,
	isLabelHidden = false,
	hint,
	hintId,
	error,
	optional,
	counter,
	children,
	className,
}: Readonly<
	FieldProps & {
		/** The hint's id, from `useFieldHint`, for a field that links its hint itself. */
		hintId?: string;
	}
>) {
	return (
		<div className={cn("flex flex-col gap-1.25", className)}>
			<div
				className={isLabelHidden ? "sr-only" : "flex items-baseline gap-1.5"}
			>
				<AriaLabel className="text-caption text-ink font-semibold">
					{label}
				</AriaLabel>
				{optional && (
					<span className="text-caption text-ink-3">(optional)</span>
				)}
				<span className="flex-1" />
				{counter && (
					<span className="figures text-caption text-ink-3">
						{counter}
					</span>
				)}
			</div>
			{children}
			{messageOf({ hint, hintId, error })}
		</div>
	);
}
