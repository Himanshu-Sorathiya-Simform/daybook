import { Button as AriaButton } from "react-aria-components";

import { GoalMark } from "@/components/data/GoalMark";
import type { GoalSummary } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { goalIdeas, type GoalPreset } from "../lib/ideas";

export type GoalIdeasProps = {
	summary: Pick<GoalSummary, "spentMonthlyMinor">;
	formats: GoalFormats;
	/** Opens the form with the idea's values. */
	onPick: (preset: GoalPreset) => void;
};

/** The empty page's four ideas (BR-F06-45), each a button that opens the form filled in. */
export function GoalIdeas({ summary, formats, onPick }: Readonly<GoalIdeasProps>) {
	return (
		<ul className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2.5">
			{goalIdeas(summary, formats).map(({ title, detail, look, preset }) => (
				<li
					key={title}
					className="flex"
				>
					<AriaButton
						onPress={() => onPick(preset)}
						className="rounded-section border-line-strong bg-page hover:bg-soft focus-visible:focus-ring flex flex-1 cursor-pointer flex-col items-start gap-2 border p-3.5 text-start transition-colors duration-(--dur-fast) ease-out"
					>
						<GoalMark {...look} />
						<span className="text-body text-ink font-semibold">
							{title}
						</span>{" "}
						<span className="text-caption text-ink-2 figures">
							{detail}
						</span>
					</AriaButton>
				</li>
			))}
		</ul>
	);
}
