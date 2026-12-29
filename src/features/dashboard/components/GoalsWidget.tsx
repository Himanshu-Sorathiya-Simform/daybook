"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { WIDGET_TEXT } from "../lib/messages";
import { WidgetFrame } from "./WidgetFrame";

/**
 * Goals (BR-F08-13). Reads "No Goals yet." for every account until the Goals page is built.
 *
 * TODO(F06): show `goals` from the dashboard's answer, which already carries the first 4 active
 * Goals: the progress bars, the required monthly amounts and the lock badges.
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
