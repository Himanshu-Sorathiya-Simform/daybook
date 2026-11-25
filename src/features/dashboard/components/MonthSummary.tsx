"use client";

import { Section } from "@/components/surfaces/Section";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import type { PageLocale } from "@/lib/profile";
import { SavingsPanel } from "./SavingsPanel";
import { SpendingPanel } from "./SpendingPanel";

export type MonthSummaryProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * The month summary (BR-F08-07, BR-F08-08, D-632): always above the widgets, in every view.
 * Two halves in one section: spending against the month before with the day strip, and the
 * month's savings. It stacks above what follows, so the day popover floats over the widgets
 * (D-648). They sit side by side from 960 px of room and stack below it.
 */
export function MonthSummary({ data, locale }: Readonly<MonthSummaryProps>) {
	return (
		<Section className="relative z-10 grid grid-cols-[repeat(auto-fit,minmax(min(100%,28.75rem),1fr))] gap-x-12 gap-y-7 px-6 py-5.5 max-md:p-4.5">
			<SpendingPanel
				data={data}
				locale={locale}
			/>
			<SavingsPanel
				data={data}
				locale={locale}
			/>
		</Section>
	);
}
