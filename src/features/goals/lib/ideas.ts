import { moneyOf } from "@/lib/budgets/labels";
import { maxMinor } from "@/lib/currency";
import type { GoalSummary } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { divideUp, formatMoneyWhole } from "@/lib/money";
import { DEFAULT_LOOK, type GoalLook } from "./look";

/** How the user plans a Goal in the form (BR-F06-27). Only a date is stored. */
export type PlanKind = "date" | "amount" | "none";

/** What an idea fills the form in with (BR-F06-45). */
export type GoalPreset = {
	name: string;
	/** `null` leaves the icon and color to be suggested from the name. */
	look: GoalLook | null;
	plan: PlanKind;
	targetMinor: number | null;
	/** Why the target is what it is, under it while it stays so. */
	targetNote: string | null;
};

export type GoalIdea = {
	title: string;
	detail: string;
	/** What its card shows. */
	look: GoalLook;
	preset: GoalPreset;
};

/** What New Goal opens with, and "Something else". */
export const BLANK: GoalPreset = {
	name: "",
	look: null,
	plan: "date",
	targetMinor: null,
	targetNote: null,
};

/** 3 months of spending rounded up to a multiple of the largest power of ten that is not above
 * it: 29,608.50 a month gives 90,000.00 (F06 section 5). `null` without spending to go by, or
 * when it is more than a target can be. */
export function threeMonthsMinor(
	spentMonthlyMinor: number | null,
	currency: GoalFormats["currency"],
): number | null {
	if (spentMonthlyMinor === null || spentMonthlyMinor <= 0) return null;
	const months = spentMonthlyMinor * 3;
	if (months > maxMinor(currency)) return null;
	let step = 1;
	while (step * 10 <= months) step *= 10;
	const rounded = divideUp(months, step) * step;
	return rounded > maxMinor(currency) ? null : rounded;
}

/** The empty page's ideas, in order (BR-F06-45). */
export function goalIdeas(
	{ spentMonthlyMinor }: Pick<GoalSummary, "spentMonthlyMinor">,
	f: GoalFormats,
): GoalIdea[] {
	const target = threeMonthsMinor(spentMonthlyMinor, f.currency);
	const spending = "3 months of your spending";
	const idea = (
		title: string,
		detail: string,
		look: GoalLook,
		preset: Partial<GoalPreset>,
	): GoalIdea => ({
		title,
		detail,
		look,
		preset: { ...BLANK, name: title, look, ...preset },
	});
	return [
		idea(
			"Emergency fund",
			target === null ? spending : (
				`${spending}, about ${formatMoneyWhole(target, f.currency, f.numberLocale)}`
			),
			{ icon: "shield", color: "blue" },
			{
				plan: "none",
				targetMinor: target,
				targetNote:
					target === null ? null : (
						`You spend about ${moneyOf(spentMonthlyMinor as number, f)} a month. This is 3 months, rounded up.`
					),
			},
		),
		idea("Vacation", "A trip with a date", { icon: "plane", color: "teal" }, {}),
		idea(
			"Car",
			"A bigger target, by what you can save",
			{ icon: "car", color: "orange" },
			{ plan: "amount" },
		),
		idea("Something else", "Start from blank", DEFAULT_LOOK, BLANK),
	];
}
