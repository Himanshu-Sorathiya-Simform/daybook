"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

/**
 * Investments (BR-F08-15). Until F07 is built the dashboard has no portfolio (`investments:
 * null`), and this reads "No investments yet." with no Simulated badge (D-640); F07 brings the
 * value, the change, the return and the sparkline with the portfolio itself.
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
