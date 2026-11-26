"use client";

import { useState } from "react";

import { InvalidLinkNotice } from "@/components/feedback/InvalidLinkNotice";
import { Section } from "@/components/surfaces/Section";
import { useOnline } from "@/hooks/useOnline";
import { monthOf } from "@/lib/budgets/months";
import { cn } from "@/lib/cn";
import { asOfText } from "@/lib/date-format";
import { defaultWidgets } from "@/lib/dashboard/views";
import { shownWidgets } from "@/lib/dashboard/layout";
import type { PageLocale } from "@/lib/profile";
import { useDashboard } from "../hooks/useDashboard";
import { useDashboardUrl } from "../hooks/useDashboardUrl";
import { useMonthAnnouncement } from "../hooks/useMonthAnnouncement";
import type { StripView } from "../lib/summary";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { DashboardWidget } from "./DashboardWidget";
import { LoadFailure } from "./LoadFailure";
import { MonthSummary } from "./MonthSummary";
import { OnboardingPanel } from "./OnboardingPanel";
import { WidgetGrid } from "./WidgetGrid";

export type DashboardPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: PageLocale;
	/** Whether the device's last window was wide (the `daybook_wide` cookie), so the server draws
	 * the widget grid with six columns or one (D-629). */
	initialWide: boolean;
	className?: string;
};

/**
 * The Dashboard page (F08 section 6), from top to bottom: the header with the month control
 * (BR-F08-01), the invalid-link notice (FIL-5), then the month: the skeleton while its figures
 * load, the failure with Retry when they cannot (BR-F08-33), the onboarding panel for an
 * empty account (BR-F08-19), else the summary and the widgets. Everything follows the URL's
 * `month`. A month change announces the new month in a live region (flow 7.2).
 *
 * While the next month loads, the picker keeps the range and the menu its figures from the
 * month read before (`useDashboard`); the body shows only a month's own figures.
 */
export function DashboardPage({
	locale,
	initialWide,
	className,
}: Readonly<DashboardPageProps>) {
	const current = monthOf(locale.today);
	const url = useDashboardUrl(current);
	const online = useOnline();
	const query = useDashboard(url.month);
	const data = query.isPlaceholderData ? undefined : query.data;
	const known = query.data;
	// A read waiting for a connection, with nothing saved to show, is told apart from one that
	// failed: offline there is nothing to retry (D-656).
	const waiting = !data && query.fetchStatus === "paused";
	const failure =
		query.isError ? ("error" as const)
		: waiting ? ("offline" as const)
		: null;
	const announcement = useMonthAnnouncement(url.month, locale.dateLocale);
	// Daily or Pace stays while the page is open, across months, and starts on Daily after a
	// reload (BR-F08-29, D-651). The summary below is remounted for each month, so it is kept here.
	const [stripView, setStripView] = useState<StripView>("daily");

	const body = () => {
		if (failure) {
			return (
				<Section>
					<LoadFailure
						offline={failure === "offline"}
						onRetry={() => void query.refetch()}
					/>
				</Section>
			);
		}
		if (!data) return <DashboardSkeleton />;
		if (data.accountEmpty) return <OnboardingPanel />;
		// The summary is remounted for each month, so a selected day never carries over (D-643).
		return (
			<MonthSummary
				key={data.month}
				data={data}
				locale={locale}
				stripView={stripView}
				onStripViewChange={setStripView}
			/>
		);
	};

	// The widgets of the month follow the summary (BR-F08-09 to BR-F08-17). Until views arrive,
	// every user's page is Overview. An empty account keeps only the widgets that are not
	// finance ones (BR-F08-19); while the month loads or fails its emptiness is unknown, so all
	// of them show, each in its own state.
	const widgets = shownWidgets(defaultWidgets(), data?.accountEmpty ?? false);

	return (
		<div
			className={cn(
				"flex flex-col gap-4 px-8 py-7 max-md:px-4 max-md:py-5",
				className,
			)}
		>
			<DashboardHeader
				month={url.month}
				current={current}
				earliest={known?.earliestMonth ?? null}
				months={known?.months}
				isLoadingMonths={query.isPending || query.isPlaceholderData}
				currency={locale.currency}
				dateLocale={locale.dateLocale}
				numberLocale={locale.numberLocale}
				asOf={asOfText(online, query.dataUpdatedAt, locale)}
				onMonthChange={url.setMonth}
			/>
			{url.notice && <InvalidLinkNotice onDismiss={url.dismissNotice} />}
			{body()}
			<WidgetGrid
				widgets={widgets}
				initialWide={initialWide}
				renderWidget={(id) => (
					<DashboardWidget
						id={id}
						data={data}
						failure={failure}
						onRetry={() => void query.refetch()}
						locale={locale}
					/>
				)}
			/>
			<div
				role="status"
				aria-live="polite"
				className="sr-only"
			>
				{announcement}
			</div>
		</div>
	);
}
