"use client";

import type { CSSProperties } from "react";
import {
	RadioButton as AriaRadioButton,
	RadioField as AriaRadioField,
	RadioGroup as AriaRadioGroup,
} from "react-aria-components";

import { GoalMark } from "@/components/data/GoalMark";
import { Field } from "@/components/forms/Field";
import { cn } from "@/lib/cn";
import { goalColor } from "@/lib/goals/labels";
import { ENTRY_TEXT } from "../lib/entry";
import type { GoalChoice } from "../lib/goals";

export type GoalPickerProps = {
	/** The Goals in order; at least one. */
	choices: readonly GoalChoice[];
	/** The chosen Goal's id. One that is not among the choices shows none chosen. */
	value: string | null;
	onChange: (id: string) => void;
	error?: string | undefined;
	isDisabled?: boolean;
	className?: string;
};

/**
 * The Goal of a To Goal or From Goal Transaction (BR-F03-51), as tiles of its icon, its name with
 * its percent, and one line: what it needs, or what is in it. A radio group like the category's
 * tiles: Tab lands on the chosen one, and the arrow keys move and choose. The chosen tile takes
 * the Goal's color, with a heavier edge, so color is never the only sign.
 */
export function GoalPicker({
	choices,
	value,
	onChange,
	error,
	isDisabled = false,
	className,
}: Readonly<GoalPickerProps>) {
	// With a value that no tile has, Tab would reach none of them.
	const chosen = choices.some(({ id }) => id === value) ? value : null;
	return (
		<AriaRadioGroup
			value={chosen}
			onChange={onChange}
			isInvalid={Boolean(error)}
			isDisabled={isDisabled}
			className={cn("flex flex-col", className)}
		>
			<Field
				label={ENTRY_TEXT.goal}
				error={error}
			>
				<div className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-1.5">
					{choices.map(({ id, icon, color, title, detail }) => (
						<AriaRadioField
							key={id}
							value={id}
							style={{ "--tile": goalColor(color) } as CSSProperties}
							className="flex min-w-0"
						>
							<AriaRadioButton
								className={cn(
									"rounded-control border-line-strong bg-page text-ink flex min-h-14.5 min-w-0 flex-1 cursor-pointer items-center gap-2.5 border px-3 py-2",
									"selected:border-(--tile) selected:bg-(--tile)/14 selected:ring-1 selected:ring-(--tile) selected:ring-inset",
									"focus-visible:focus-ring",
									"disabled:text-ink-3 disabled:cursor-not-allowed",
								)}
							>
								<GoalMark
									icon={icon}
									color={color}
									size="sm"
								/>
								<span className="flex min-w-0 flex-col">
									<span className="text-label figures font-semibold wrap-anywhere">
										{title}
									</span>
									<span className="text-caption text-ink-2 figures">
										{/* Read as "Vacation · 16.7%, ₹5,000.00 in it", not run together. */}
										<span className="sr-only">,</span> {detail}
									</span>
								</span>
							</AriaRadioButton>
						</AriaRadioField>
					))}
				</div>
			</Field>
		</AriaRadioGroup>
	);
}
