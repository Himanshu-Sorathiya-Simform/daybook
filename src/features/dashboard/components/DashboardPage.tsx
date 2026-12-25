"use client";

import { useState } from "react";

import { InvalidLinkNotice } from "@/components/feedback/InvalidLinkNotice";
import { Section } from "@/components/surfaces/Section";
import { useOnline } from "@/hooks/useOnline";
import { monthOf } from "@/lib/budgets/months";
import { cn } from "@/lib/cn";
import { asOfText } from "@/lib/date-format";
import { shownWidgets } from "@/lib/dashboard/layout";
import { widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { useDashboard } from "../hooks/useDashboard";
import { useDashboardViews } from "../hooks/useDashboardViews";
import { useLayout } from "../hooks/useLayout";
import { useSaveViews } from "../hooks/useSaveViews";
import { useDashboardUrl } from "../hooks/useDashboardUrl";
import { useMonthAnnouncement } from "../hooks/useMonthAnnouncement";
import type { StripView } from "../lib/summary";
import { CustomizeBar } from "./CustomizeBar";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { DashboardWidget } from "./DashboardWidget";
import { LoadFailure } from "./LoadFailure";
import { MonthSummary } from "./MonthSummary";
import { OnboardingPanel } from "./OnboardingPanel";
import { ViewPills } from "./ViewPills";
import { WidgetToolbar } from "./WidgetToolbar";
import { WidgetGrid } from "./WidgetGrid";

/** Why the month cannot be shown, `null` when nothing is wrong (BR-F08-33, D-656). */
function loadFailure(
	isError: boolean,
	waiting: boolean,
): "error" | "offline" | null {
	if (isError) return "error";
	return waiting ? "offline" : null;
}

export type DashboardPageProps = {
	/** The profile's formats and its today, from the server render (TIME-5). */
	locale: PageLocale;
	/** Whether the device's last window was wide (the `daybook_wide` cookie), so the server draws
	 * the widget grid with six columns or one (D-629). */
	initialWide: boolean;
	/** The view this device's cookie named, `overview` or a view id (BR-F08-27, D-637). */
	initialViewId: string | null;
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
	initialViewId,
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
	const failure = loadFailure(query.isError, waiting);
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

	// The views, held by the page so every edit shows at once (BR-F08-22, BR-F08-25). The user's
	// own come from the server's read, which hydrates here.
	const layout = useLayout();
	const views = useDashboardViews({
		views: layout.data?.views ?? [],
		viewId: initialViewId,
	});
	useSaveViews({
		pending: views.pending,
		onSaved: views.saved,
		onFailed: views.failed,
	});
	// The onboarding panel replaces the pills and the finance widgets while the account is empty
	// (BR-F08-19); while the month loads or fails its emptiness is unknown, so they show, each
	// widget in its own state. The widgets are those of the view shown (BR-F08-09 to BR-F08-17).
	const accountEmpty = data?.accountEmpty ?? false;
	const widgets = shownWidgets(views.current.widgets, accountEmpty);
	const visible = views.current.widgets.filter((entry) => !entry.hidden);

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
			{!accountEmpty && (
				<ViewPills
					pills={views.pills}
					selectedId={views.selectedId}
					editing={views.editing}
					canCustomize={views.current.own}
					onSelect={views.select}
					onCustomize={views.customize}
					onNewView={views.newView}
					atLimit={views.atLimit}
					offline={!online}
					returnFocus={views.returnFocus}
				/>
			)}
			{!accountEmpty && views.editing && (
				<CustomizeBar
					name={views.current.name}
					hidden={views.hidden.map((entry) => ({
						id: entry.id,
						title: widgetTitle(entry.id),
					}))}
					onShow={views.show}
					onRename={views.rename}
					onDelete={views.remove}
					onReset={views.reset}
					onCancel={views.cancel}
					onDone={views.done}
					offline={!online}
					focusTitle={views.barFocus}
				/>
			)}
			{body()}
			<WidgetGrid
				widgets={widgets}
				initialWide={initialWide}
				editing={views.editing && !accountEmpty}
				renderToolbar={(placement) => {
					const place = visible.findIndex(
						(entry) => entry.id === placement.id,
					);
					return (
						<WidgetToolbar
							id={placement.id}
							size={placement.size}
							canMoveEarlier={place > 0}
							canMoveLater={place < visible.length - 1}
							isDisabled={!online}
							onResize={(size) => views.resize(placement.id, size)}
							onMove={(direction) =>
								views.move(placement.id, direction)
							}
							onHide={() => views.hide(placement.id)}
						/>
					);
				}}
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
				aria-label="Dashboard changes"
				className="sr-only"
			>
				{views.status?.kind === "change" && (
					<span key={views.status.count}>{views.status.text}</span>
				)}
			</div>
			<div
				role="status"
				aria-live="polite"
				aria-label="Month"
				className="sr-only"
			>
				{announcement}
			</div>
		</div>
	);
}
