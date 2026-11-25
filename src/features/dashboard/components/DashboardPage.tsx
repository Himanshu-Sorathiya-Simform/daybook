"use client";

import { useState } from "react";

import { EmptyState } from "@/components/feedback/EmptyState";
import { InvalidLinkNotice } from "@/components/feedback/InvalidLinkNotice";
import { Section } from "@/components/surfaces/Section";
import { useOnline } from "@/hooks/useOnline";
import { monthOf } from "@/lib/budgets/months";
import { cn } from "@/lib/cn";
import { asOfText } from "@/lib/date-format";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import type { PageLocale } from "@/lib/profile";
import { useDashboard } from "../hooks/useDashboard";
import { useDashboardUrl } from "../hooks/useDashboardUrl";
import { useMonthAnnouncement } from "../hooks/useMonthAnnouncement";
import { PAGE_TEXT } from "../lib/messages";
import type { StripView } from "../lib/summary";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { MonthSummary } from "./MonthSummary";
import { OnboardingPanel } from "./OnboardingPanel";

export type DashboardPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: PageLocale;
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
export function DashboardPage({ locale, className }: Readonly<DashboardPageProps>) {
	const current = monthOf(locale.today);
	const url = useDashboardUrl(current);
	const online = useOnline();
	const query = useDashboard(url.month);
	const data = query.isPlaceholderData ? undefined : query.data;
	const known = query.data;
	const failed = query.isError || (!data && query.fetchStatus === "paused");
	const announcement = useMonthAnnouncement(url.month, locale.dateLocale);
	// Daily or Pace stays while the page is open, across months, and starts on Daily after a
	// reload (BR-F08-29, D-651). The summary below is remounted for each month, so it is kept here.
	const [stripView, setStripView] = useState<StripView>("daily");

	const body = () => {
		if (failed) {
			return (
				<Section>
					<EmptyState
						title={DASHBOARD_MESSAGES.widgetFailed}
						action={PAGE_TEXT.retry}
						onAction={() => void query.refetch()}
					/>
				</Section>
			);
		}
		if (!data) return <DashboardSkeleton />;
		if (data.accountEmpty) return <OnboardingPanel />;
		// The summary is remounted for each month, so a selected day never carries over (D-643).
		// The widgets of the month follow it (BR-F08-09 to BR-F08-17).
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
