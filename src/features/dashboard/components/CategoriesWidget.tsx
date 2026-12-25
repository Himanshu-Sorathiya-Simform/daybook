"use client";

import { useState } from "react";

import { Button } from "@/components/actions/Button";
import { CategoryBars } from "@/components/data/CategoryBars";
import { FigureTable } from "@/components/data/FigureTable";
import { EmptyState } from "@/components/feedback/EmptyState";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { formatMonth } from "@/lib/date-format";
import type { PageLocale } from "@/lib/profile";
import { categoryBars, categoryRows } from "../lib/categories";
import { categoryTableCaption, noSpendingIn, WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

export type CategoriesWidgetProps = { data: DashboardAnswer; locale: PageLocale };

/**
 * Spending by category (BR-F08-11): horizontal bars of the month's top 6 categories and Other,
 * each opening the month's Transactions in it, with the total and the footnote when refunds
 * exceeded a category. "View as table" lists every category (D-117) and "View as chart" goes
 * back. A month without spending says so.
 */
export function CategoriesWidget({ data, locale }: Readonly<CategoriesWidgetProps>) {
	const [asTable, setAsTable] = useState(false);
	const monthName = formatMonth(data.month, locale, "long");
	const items = categoryBars(data);
	const empty = items.length === 0;

	const body = () => {
		if (empty) {
			return (
				<EmptyState
					compact
					title={noSpendingIn(monthName)}
				/>
			);
		}
		if (asTable) {
			return (
				<FigureTable
					caption={categoryTableCaption(monthName)}
					columns={[
						WIDGET_TEXT.category,
						WIDGET_TEXT.spent,
						WIDGET_TEXT.share,
					]}
					rows={categoryRows(data.categories, locale)}
				/>
			);
		}
		return (
			<CategoryBars
				items={items}
				currency={locale.currency}
				numberLocale={locale.numberLocale}
				totalLabel={WIDGET_TEXT.total}
				negativeNote={DASHBOARD_MESSAGES.refundsExceeded}
			/>
		);
	};

	return (
		<WidgetFrame
			title={widgetTitle("categories")}
			{...(empty ?
				{}
			:	{
					action: (
						<Button
							variant="ghost"
							size="sm"
							onPress={() => setAsTable((was) => !was)}
						>
							{asTable ?
								WIDGET_TEXT.viewAsChart
							:	WIDGET_TEXT.viewAsTable}
						</Button>
					),
				})}
		>
			{body()}
		</WidgetFrame>
	);
}
