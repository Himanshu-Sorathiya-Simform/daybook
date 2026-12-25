"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/actions/Button";
import { Chart } from "@/components/charts/Chart";
import { FigureTable } from "@/components/data/FigureTable";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { widgetTitle } from "@/lib/dashboard/widgets";
import type { PageLocale } from "@/lib/profile";
import { INCOME_HEIGHT, incomeExpensesView } from "../lib/incomeExpenses";
import { incomeTableCaption, WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

export type IncomeExpensesWidgetProps = {
	data: DashboardAnswer;
	locale: PageLocale;
};

/**
 * Income vs expenses (BR-F08-12, D-654): grouped bars of income and spending for the 12 months
 * ending at the month, with a legend of Income and Spending. A press on a bar opens that
 * month's Transactions with the bar's types. The chart is a picture for a screen reader, with
 * its figures in the label; "View as table" lists the 12 months with both, and is how the figures
 * are reached without a pointer.
 */
export function IncomeExpensesWidget({
	data,
	locale,
}: Readonly<IncomeExpensesWidgetProps>) {
	const router = useRouter();
	const [asTable, setAsTable] = useState(false);
	const view = incomeExpensesView(data, locale);
	return (
		<WidgetFrame
			title={widgetTitle("incomeExpenses")}
			action={
				<Button
					variant="ghost"
					size="sm"
					onPress={() => setAsTable((was) => !was)}
				>
					{asTable ? WIDGET_TEXT.viewAsChart : WIDGET_TEXT.viewAsTable}
				</Button>
			}
		>
			{asTable ?
				<FigureTable
					caption={incomeTableCaption}
					columns={[
						WIDGET_TEXT.month,
						WIDGET_TEXT.income,
						WIDGET_TEXT.spending,
					]}
					rows={view.rows}
				/>
			:	<>
					<Chart
						option={view.option}
						label={view.label}
						height={INCOME_HEIGHT}
						onSelect={(mark) => {
							const href = view.opens(mark);
							if (href) router.push(href);
						}}
					/>
					<div className="text-caption text-ink-2 mt-2 flex gap-4">
						<span>
							<span
								aria-hidden="true"
								data-part="income-key"
								className="bg-accent mr-1.5 inline-block size-2.5 rounded-xs align-middle"
							/>
							{WIDGET_TEXT.income}
						</span>
						<span>
							<span
								aria-hidden="true"
								data-part="spending-key"
								className="bg-bar mr-1.5 inline-block size-2.5 rounded-xs align-middle"
							/>
							{WIDGET_TEXT.spending}
						</span>
					</div>
				</>
			}
		</WidgetFrame>
	);
}
