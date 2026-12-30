"use client";

import {
	RadioButton as AriaRadioButton,
	RadioField as AriaRadioField,
	RadioGroup as AriaRadioGroup,
} from "react-aria-components";

import { cn } from "@/lib/cn";

export type SegmentedOption =
	| string
	| {
			value: string;
			label: string;
			/** Classes for this option alone, such as `max-md:hidden` for one that a narrow window
			 * does not offer: CSS decides, so the server draws the final group (D-629). */
			className?: string;
			/** Shown, but not one that can be chosen; the arrow keys pass it. */
			isDisabled?: boolean;
	  };

export type SegmentedProps = {
	options: SegmentedOption[];
	/** The chosen option, or `null` while nothing can be chosen yet, such as onboarding's week
	 * start before a country. */
	value: string | null;
	onChange: (value: string) => void;
	/** The group's accessible name. It is a radio group, so it always needs one. */
	label: string;
	size?: "sm" | "md";
	/** The options share the full width equally, with their labels centred, as the entry
	 * dialog's Type does. On a phone 3 share a line, so
	 * more than 3 take a second one. Otherwise each is as wide as its label. */
	fill?: boolean;
	isDisabled?: boolean;
	/** Submits the chosen value with a form under this name. */
	name?: string;
	/** The id of text that describes the choice, such as a hint shown beside it. */
	"aria-describedby"?: string;
	className?: string;
};

const sizes = {
	sm: "h-6.5 text-caption",
	md: "h-8 text-label",
};

/**
 * A choice of two to five options that stay visible: Daily or Pace, the transaction type. It is a
 * radio group, so once a value is given one option is always chosen, Tab lands on the chosen
 * one, and the arrow keys move and choose.
 */
export function Segmented({
	options,
	value,
	onChange,
	label,
	size = "md",
	fill = false,
	isDisabled = false,
	name,
	"aria-describedby": describedBy,
	className,
}: Readonly<SegmentedProps>) {
	return (
		<AriaRadioGroup
			aria-label={label}
			{...(describedBy ? { "aria-describedby": describedBy } : {})}
			orientation="horizontal"
			value={value}
			onChange={onChange}
			isDisabled={isDisabled}
			{...(name ? { name } : {})}
			className={cn(
				"rounded-control bg-soft gap-0.5 p-0.5",
				fill ? "flex w-full flex-wrap" : "inline-flex",
				className,
			)}
		>
			{options.map((option) => {
				const {
					value: id,
					label: text,
					className: optionClass,
					isDisabled: isOff = false,
				} =
					typeof option === "string" ?
						{ value: option, label: option, className: undefined }
					:	{ className: undefined, ...option };
				return (
					<AriaRadioField
						key={id}
						value={id}
						isDisabled={isOff}
						className={cn(
							"flex",
							fill && "flex-1 max-[30rem]:basis-[30%]",
							optionClass,
						)}
					>
						<AriaRadioButton
							className={cn(
								"text-ink-2 inline-flex cursor-pointer items-center rounded-lg border border-transparent px-3 font-semibold whitespace-nowrap",
								fill && "flex-1 justify-center max-[30rem]:px-1.5",
								"transition-colors duration-(--dur-fast) ease-out max-md:min-h-11",
								"selected:border-line selected:bg-page selected:text-ink",
								"focus-visible:focus-ring",
								"disabled:text-ink-3 disabled:cursor-not-allowed",
								isOff && "opacity-50",
								sizes[size],
							)}
						>
							{text}
						</AriaRadioButton>
					</AriaRadioField>
				);
			})}
		</AriaRadioGroup>
	);
}
