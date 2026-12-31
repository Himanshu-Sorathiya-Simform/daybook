"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import {
	Label as AriaLabel,
	RadioButton as AriaRadioButton,
	RadioField as AriaRadioField,
	RadioGroup as AriaRadioGroup,
} from "react-aria-components";

import { GOAL_ICON_MARKS } from "@/components/data/goalIcons";
import { goalColor } from "@/lib/goals/labels";
import {
	GOAL_COLORS,
	GOAL_ICONS,
	type GoalColor,
	type GoalIcon,
} from "@/lib/goals/model";
import { COLOR_NAMES, type GoalLook, ICON_NAMES } from "../lib/look";
import { FORM_TEXT } from "../lib/messages";

export type IconColorPickerProps = {
	value: GoalLook;
	onChange: (look: GoalLook) => void;
	isDisabled: boolean;
};

/** One of the two lists: its label with the chosen one's name, and a tile for each. */
function Tiles<Key extends string>({
	label,
	options,
	names,
	value,
	onChange,
	isDisabled,
	autoFocus = false,
	draw,
}: Readonly<{
	label: string;
	options: readonly Key[];
	names: Record<Key, string>;
	value: Key;
	onChange: (value: Key) => void;
	isDisabled: boolean;
	/** The chosen tile takes the focus when the tiles first show. */
	autoFocus?: boolean;
	draw: (key: Key, isSelected: boolean) => ReactNode;
}>) {
	return (
		<AriaRadioGroup
			value={value}
			onChange={(key) => onChange(key as Key)}
			isDisabled={isDisabled}
			className="flex flex-col gap-1.5"
		>
			<div className="text-caption flex gap-1.5">
				<AriaLabel className="text-ink font-semibold">{label}</AriaLabel>
				{/* Each tile has its own name for a screen reader. */}
				<span
					aria-hidden="true"
					className="text-ink-2"
				>
					{names[value]}
				</span>
			</div>
			<div className="flex flex-wrap gap-1.5">
				{options.map((key) => (
					<AriaRadioField
						key={key}
						value={key}
						autoFocus={autoFocus && key === value}
						className="flex"
					>
						<AriaRadioButton className="rounded-control border-line bg-page text-ink selected:border-accent selected:bg-accent-soft selected:ring-accent focus-visible:focus-ring hover:bg-soft selected:ring-1 selected:ring-inset flex size-11 cursor-pointer items-center justify-center border disabled:cursor-not-allowed disabled:opacity-60">
							{({ isSelected }) => (
								<>
									{draw(key, isSelected)}
									<span className="sr-only">{names[key]}</span>
								</>
							)}
						</AriaRadioButton>
					</AriaRadioField>
				))}
			</div>
		</AriaRadioGroup>
	);
}

/**
 * Both of a Goal's fixed lists (BR-F06-04, BR-F06-27), each a radio group: Tab lands on the
 * chosen tile and the arrow keys move and choose. The chosen name is written beside each label,
 * and the chosen color has a check, so neither is told by its picture or shade alone.
 */
export function IconColorPicker({
	value,
	onChange,
	isDisabled,
}: Readonly<IconColorPickerProps>) {
	return (
		<div className="rounded-section border-line flex flex-col gap-3 border p-3">
			<Tiles<GoalIcon>
				label={FORM_TEXT.icon}
				options={GOAL_ICONS}
				names={ICON_NAMES}
				value={value.icon}
				onChange={(icon) => onChange({ ...value, icon })}
				isDisabled={isDisabled}
				autoFocus
				draw={(icon) => {
					const Icon = GOAL_ICON_MARKS[icon];
					return (
						<Icon
							aria-hidden="true"
							className="size-4.75"
						/>
					);
				}}
			/>
			<Tiles<GoalColor>
				label={FORM_TEXT.color}
				options={GOAL_COLORS}
				names={COLOR_NAMES}
				value={value.color}
				onChange={(color) => onChange({ ...value, color })}
				isDisabled={isDisabled}
				draw={(color, isSelected) => (
					<span
						aria-hidden="true"
						className="text-page flex size-6.5 items-center justify-center rounded-full"
						style={{ background: goalColor(color) }}
					>
						{isSelected && (
							<Check
								strokeWidth={3}
								className="size-3.75"
							/>
						)}
					</span>
				)}
			/>
		</div>
	);
}
