"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

/**
 * Investments (BR-F08-15). The dashboard's answer already carries the portfolio, but until the
 * Investments page is built this reads "No investments yet." with no Simulated badge (D-640);
 * the page brings the value, the change, the return and the sparkline.
 */
export function InvestmentsWidget() {
	return (
		<WidgetFrame title={widgetTitle("investments")}>
			<EmptyState
				compact
				title={WIDGET_TEXT.noInvestments}
			/>
		</WidgetFrame>
	);
}
