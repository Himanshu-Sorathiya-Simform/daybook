import { moneyOf, percentOf } from "@/lib/budgets/labels";
import type { DashboardGoal } from "@/lib/dashboard/answers";
import { type GoalFormats, requiredLine } from "@/lib/goals/labels";
import { goalHref } from "@/lib/open-param";
import { WIDGET_TEXT } from "./messages";

/** One Goal of the Goals widget (BR-F08-13). */
export type GoalWidgetRow = Pick<
	DashboardGoal,
	"id" | "name" | "icon" | "color" | "percentTenths" | "locked"
> & {
	/** "16.7%". */
	percent: string;
	/** "₹5,000.00 of ₹30,000.00". */
	figures: string;
	/** "₹6,250.00 a month to make March", for a Goal that must save each month until its date. */
	need: string | null;
	/** The Goal on the Goals page. */
	href: string;
	/** What a screen reader reads for the row's link: all it shows, in order. */
	label: string;
};

/** The month's Goals as the widget shows them (BR-F08-13), in the answer's order. */
export function goalRows(
	goals: readonly DashboardGoal[],
	formats: GoalFormats,
): GoalWidgetRow[] {
	return goals.map((goal) => {
		const { id, name, icon, color, percentTenths, locked } = goal;
		const percent = percentOf(percentTenths, formats);
		const figures = `${moneyOf(goal.progressMinor, formats)} of ${moneyOf(goal.targetMinor, formats)}`;
		const need = requiredLine(goal, formats);
		const said = [name, locked && WIDGET_TEXT.locked, percent, figures, need];
		return {
			id,
			name,
			icon,
			color,
			percentTenths,
			locked,
			percent,
			figures,
			need,
			href: goalHref(id),
			label: said.filter(Boolean).join(", "),
		};
	});
}
