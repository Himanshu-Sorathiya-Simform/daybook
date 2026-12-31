"use client";

import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { ErrorBoundary } from "@/components/feedback/ErrorBoundary";
import { type WidgetId, widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { BudgetsWidget } from "./BudgetsWidget";
import { CategoriesWidget } from "./CategoriesWidget";
import { GoalsWidget } from "./GoalsWidget";
import { HeatmapWidget } from "./HeatmapWidget";
import { IncomeExpensesWidget } from "./IncomeExpensesWidget";
import { InvestmentsWidget } from "./InvestmentsWidget";
import { LoadFailure } from "./LoadFailure";
import { RecentWidget } from "./RecentWidget";
import { UpcomingWidget } from "./UpcomingWidget";
import { WidgetFrame } from "./WidgetFrame";
import { WidgetSkeleton } from "./WidgetSkeleton";

export type DashboardWidgetProps = {
	id: WidgetId;
	/** The month's answer, or `undefined` while it loads or when its read failed. */
	data: DashboardAnswer | undefined;
	/** Why there is nothing to show (BR-F08-33, D-644, D-656): the dashboard read failed, or there
	 * is no connection and nothing saved. Every widget that reads it shares it. */
	failure: "error" | "offline" | null;
	/** Asks for that one read again, which refreshes every widget. */
	onRetry: () => void;
	locale: PageLocale;
};

function widget({
	id,
	data,
	failure,
	onRetry,
	locale,
}: Readonly<DashboardWidgetProps>) {
	if (id === "heatmap") return <HeatmapWidget />;
	if (failure) {
		return (
			<WidgetFrame title={widgetTitle(id)}>
				<LoadFailure
					offline={failure === "offline"}
					onRetry={onRetry}
				/>
			</WidgetFrame>
		);
	}
	if (!data) return <WidgetSkeleton id={id} />;
	switch (id) {
		case "recent":
			return (
				<RecentWidget
					data={data}
					locale={locale}
				/>
			);
		case "budgets":
			return (
				<BudgetsWidget
					data={data}
					locale={locale}
				/>
			);
		case "categories":
			return (
				<CategoriesWidget
					data={data}
					locale={locale}
				/>
			);
		case "incomeExpenses":
			return (
				<IncomeExpensesWidget
					data={data}
					locale={locale}
				/>
			);
		case "goals":
			return (
				<GoalsWidget
					data={data}
					locale={locale}
				/>
			);
		case "upcoming":
			return (
				<UpcomingWidget
					data={data}
					locale={locale}
				/>
			);
		case "investments":
			return <InvestmentsWidget />;
	}
}

/**
 * One widget of the grid, by its registry id (BR-F08-09 to BR-F08-17, BR-F08-34). Every widget but
 * the heat map reads the one dashboard answer, so they share its states: the failure with Retry
 * when the read failed (or that there is no connection), a skeleton of their own shape while it loads, then their figures. The
 * heat map's locked card reads nothing and stays through all of it.
 *
 * Each widget, frame and all, is inside an error boundary (BR-F08-33, D-644): one that throws
 * while drawing shows "This could not be loaded." with Retry in its own section, which draws it
 * again, and the others render. A new answer draws it again too.
 */
export function DashboardWidget(props: Readonly<DashboardWidgetProps>) {
	return (
		<ErrorBoundary
			resetKey={props.data}
			fallback={(retry) => (
				<WidgetFrame title={widgetTitle(props.id)}>
					<LoadFailure onRetry={retry} />
				</WidgetFrame>
			)}
		>
			{widget(props)}
		</ErrorBoundary>
	);
}
