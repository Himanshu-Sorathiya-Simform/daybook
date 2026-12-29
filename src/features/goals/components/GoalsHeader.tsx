import { Segmented } from "@/components/forms/Segmented";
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
};

/** The page's header (BR-F06-22): the title, the active count, "as of" while offline, and
 * "Show Goals as" with List and Timeline. CSS hides the switch below 768 px, where only the List
 * shows, so the server draws the final header (D-629). */
export function GoalsHeader({
	count,
	asOf,
	view,
	onViewChange,
	hasSwitch,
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
		</div>
	);
}
