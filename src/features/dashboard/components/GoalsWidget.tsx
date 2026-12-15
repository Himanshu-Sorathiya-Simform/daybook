"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

/**
 * Goals (BR-F08-13). Until F06 is built the dashboard has no Goals to show, and this reads "No
 * Goals yet." (D-640); F06 brings the progress bars, the required monthly amounts and the lock
 * badges with the Goals themselves.
 */
export function GoalsWidget() {
	return (
		<WidgetFrame title={widgetTitle("goals")}>
			<EmptyState
				compact
				title={WIDGET_TEXT.noGoals}
			/>
		</WidgetFrame>
	);
}
