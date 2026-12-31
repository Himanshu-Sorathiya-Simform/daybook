import { Plus } from "lucide-react";

import { Button } from "@/components/actions/Button";
import { Segmented } from "@/components/forms/Segmented";
import { PAGE_ADD } from "@/hooks/useLostFocus";
import { choiceOf } from "@/lib/device-cookies";
import { PAGE_TEXT } from "../lib/messages";
import { GOAL_VIEWS, type GoalsView } from "../lib/view";

export type GoalsHeaderProps = {
	/** "2 of 3 active", or `null` while there is no Goal to count. */
	count: string | null;
	/** "as of 14:05" while offline (F06 section 10), or `null`. */
	asOf: string | null;
	/** The view that shows. */
	view: GoalsView;
	onViewChange: (view: GoalsView) => void;
	/** Whether "Show Goals as" shows: only with an active Goal to draw. */
	hasSwitch: boolean;
	/** Opens New Goal, or `null` until the Goals have loaded, which the form reads. */
	onAdd: (() => void) | null;
};

/** The page's header (BR-F06-22): the title, the active count, "as of" while offline,
 * "Show Goals as" with List and Timeline, and New Goal, an icon button below 768 px. CSS hides the switch below 768 px, where only the List
 * shows, so the server draws the final header (D-629). */
export function GoalsHeader({
	count,
	asOf,
	view,
	onViewChange,
	hasSwitch,
	onAdd,
}: Readonly<GoalsHeaderProps>) {
	return (
		<div className="flex min-h-9.5 flex-wrap items-center gap-3 max-md:min-h-11">
			<h1 className="text-title text-ink">{PAGE_TEXT.title}</h1>
			{count !== null && (
				<span className="text-label text-ink-2 figures">{count}</span>
			)}
			{asOf !== null && <span className="text-label text-ink-2">{asOf}</span>}
			<span className="flex-1" />
			{hasSwitch && (
				<Segmented
					label={PAGE_TEXT.viewLabel}
					size="sm"
					className="max-md:hidden"
					options={GOAL_VIEWS.map((value) => ({
						value,
						label: PAGE_TEXT.viewNames[value],
					}))}
					value={view}
					onChange={(next) =>
						onViewChange(choiceOf(next, GOAL_VIEWS, "list"))
					}
				/>
			)}
			{onAdd && (
				<Button
					icon={Plus}
					onPress={onAdd}
					{...PAGE_ADD}
					className="max-md:w-11 max-md:justify-center max-md:px-0"
				>
					{/* An icon alone below 768 px; the name stays for screen readers. */}
					<span className="max-md:sr-only">{PAGE_TEXT.add}</span>
				</Button>
			)}
		</div>
	);
}
