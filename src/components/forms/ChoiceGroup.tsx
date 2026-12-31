"use client";

import type { ReactNode } from "react";
import {
	RadioButton as AriaRadioButton,
	RadioField as AriaRadioField,
	RadioGroup as AriaRadioGroup,
	Text as AriaText,
	type RadioGroupProps as AriaRadioGroupProps,
} from "react-aria-components";

import { Field, type FieldProps } from "@/components/forms/Field";
import { Skeleton } from "@/components/feedback/Skeleton";
import { useFieldHint } from "@/hooks/useFieldHint";
import { cn } from "@/lib/cn";

export type ChoiceGroupOption = {
	value: string;
	label: string;
	/** A line under the label. It is read out with the option. */
	description?: string;
	/** A facet count at the end of the row. */
	count?: number;
	/** Holds the count's place with a placeholder while the counts load. */
	countPending?: boolean;
	isDisabled?: boolean;
};

export type ChoiceGroupProps = Omit<
	AriaRadioGroupProps,
	| "children"
	| "className"
	| "style"
	| "isInvalid"
	| "validate"
	| "value"
	| "defaultValue"
	| "onChange"
>
	& Omit<FieldProps, "children" | "className"> & {
		options: ChoiceGroupOption[];
		/** The chosen option's value, or `null` when nothing is chosen yet. */
		value: string | null;
		onChange: (value: string) => void;
		/** The chosen option's own boxes, or `null` while it has none, drawn right under it. They
		 * are no part of the radio group: inside it, the arrow keys pressed in a box would move the
		 * choice. Not with a hint or an error of the group's own. */
		detail?: ReactNode;
		/** Classes for the root element, which holds the label, the options and the message. */
		className?: string;
	};

/** A set of radio buttons: one choice from a short list that should stay visible. The arrow
 * keys move between the options and choose them. With `detail`, Tab goes from the chosen option
 * to its boxes, which is also the order they are drawn in. */
export function ChoiceGroup({
	label,
	hint,
	error,
	optional,
	counter,
	options,
	detail,
	className,
	...rest
}: Readonly<ChoiceGroupProps>) {
	const { hintId, hintProps } = useFieldHint({
		hint,
		error,
		describedBy: rest["aria-describedby"],
	});
	const hasDetail = detail !== undefined;
	const chosen = options.findIndex((option) => option.value === rest.value);
	const group = (
		<AriaRadioGroup
			{...rest}
			{...hintProps}
			isInvalid={Boolean(error)}
			// Without boxes of their own, the group's parts are laid out with the detail.
			className={hasDetail ? "contents" : cn("flex flex-col", className)}
		>
			<Field
				{...{ label, hint, hintId, error, optional, counter }}
				{...(hasDetail ? { className: "contents" } : {})}
			>
				<div
					className={cn(
						hasDetail ? "contents" : "flex",
						rest.orientation === "horizontal" ?
							"flex-row gap-4"
						:	"flex-col gap-1",
					)}
				>
					{options.map((option, index) => (
						<AriaRadioField
							key={option.value}
							value={option.value}
							isDisabled={option.isDisabled ?? false}
							className={cn(
								"flex flex-col",
								hasDetail && index > chosen && "order-2",
							)}
						>
							<AriaRadioButton className="text-label text-ink disabled:text-ink-3 flex min-h-8 cursor-pointer items-center gap-2.5 disabled:cursor-not-allowed max-md:min-h-11">
								{({ isSelected, isDisabled, isFocusVisible }) => (
									<>
										<span
											className={cn(
												"bg-page flex size-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-(--dur-fast) ease-out",
												isSelected ? "border-accent" : (
													"border-edge"
												),
												isDisabled && "border-dashed",
												isFocusVisible && "focus-ring",
											)}
										>
											{isSelected && (
												<span className="bg-accent size-2 rounded-full" />
											)}
										</span>
										<span className="flex-1">
											{option.label}
										</span>
										{option.count !== undefined && " "}
										{option.count !== undefined && (
											<span className="figures text-caption text-ink-2">
												{option.count}
											</span>
										)}
										{option.count === undefined
											&& option.countPending && (
												<Skeleton className="h-3 w-4" />
											)}
									</>
								)}
							</AriaRadioButton>
							{option.description && (
								<AriaText
									slot="description"
									className="text-caption text-ink-2 ms-7"
								>
									{option.description}
								</AriaText>
							)}
						</AriaRadioField>
					))}
				</div>
			</Field>
		</AriaRadioGroup>
	);
	if (!hasDetail) return group;
	return (
		<div className={cn("flex flex-col gap-1", className)}>
			{group}
			{detail !== null && <div className="order-1 my-2 ms-7">{detail}</div>}
		</div>
	);
}
