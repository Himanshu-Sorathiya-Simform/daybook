"use client";

import { Section } from "@/components/surfaces/Section";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import type { PageLocale } from "@/lib/profile";
import type { StripView } from "../lib/summary";
import { SavingsPanel } from "./SavingsPanel";
import { SpendingPanel } from "./SpendingPanel";
import { SUMMARY_FRAME } from "./summaryLayout";

export type MonthSummaryProps = {
	data: DashboardAnswer;
	locale: PageLocale;
	/** Daily or Pace, held by the page so it stays when the month changes (D-651). */
	stripView: StripView;
	onStripViewChange: (view: StripView) => void;
};

/**
 * The month summary (BR-F08-07, BR-F08-08, D-632): always above the widgets, in every view.
 * Two halves in one section: spending against the month before with the day strip, and the
 * month's savings. It stacks above what follows, so the day popover floats over the widgets
 * (D-648). They sit side by side from 960 px of room and stack below it.
 */
export function MonthSummary({
	data,
	locale,
	stripView,
	onStripViewChange,
}: Readonly<MonthSummaryProps>) {
	return (
		<Section className={SUMMARY_FRAME}>
			<SpendingPanel
				data={data}
				locale={locale}
				view={stripView}
				onViewChange={onStripViewChange}
			/>
			<SavingsPanel
				data={data}
				locale={locale}
			/>
		</Section>
	);
}
