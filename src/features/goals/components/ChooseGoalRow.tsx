import { Check } from "lucide-react";
import {
	CheckboxButton as AriaCheckboxButton,
	CheckboxField as AriaCheckboxField,
} from "react-aria-components";

import { GoalMark } from "@/components/data/GoalMark";
import { cn } from "@/lib/cn";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { chooseDetail } from "../lib/choose";
import { CHOOSE_TEXT } from "../lib/messages";

export type ChooseGoalRowProps = { goal: GoalItem; formats: GoalFormats };

/** One Goal of the choose dialog (BR-F06-40): a checkbox with its icon, its name, how far it is
 * and when it was last added to, and what the choice makes of it, "Stays editable" or "Locked".
 * The whole row toggles it. */
export function ChooseGoalRow({ goal, formats }: Readonly<ChooseGoalRowProps>) {
	return (
		<AriaCheckboxField
			value={goal.id}
			className="border-line border-t"
		>
			<AriaCheckboxButton className="relative flex min-h-14.5 cursor-pointer items-center gap-3 py-1.5 disabled:cursor-not-allowed">
				{({ isSelected, isDisabled, isFocusVisible }) => (
					<>
						<span
							className={cn(
								"rounded-kbd flex size-4.5 shrink-0 items-center justify-center border-[1.5px] transition-colors duration-(--dur-fast) ease-out",
								isSelected ?
									"border-accent bg-accent"
								:	"border-edge bg-page",
								isDisabled && "border-dashed",
								isFocusVisible && "focus-ring",
							)}
						>
							{isSelected && (
								<Check
									aria-hidden="true"
									strokeWidth={3}
									className="text-on-accent size-3"
								/>
							)}
						</span>
						<GoalMark
							icon={goal.icon}
							color={goal.color}
							size="sm"
						/>
						<span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3">
							<span className="flex min-w-0 flex-col md:flex-1">
								<span className="text-body text-ink font-semibold wrap-anywhere">
									{goal.name}
								</span>{" "}
								<span className="text-caption text-ink-2 figures">
									{chooseDetail(goal, formats)}
								</span>
							</span>{" "}
							<span className="text-caption text-ink-2 shrink-0">
								{isSelected ?
									CHOOSE_TEXT.editable
								:	CHOOSE_TEXT.locked}
							</span>
						</span>
					</>
				)}
			</AriaCheckboxButton>
		</AriaCheckboxField>
	);
}
