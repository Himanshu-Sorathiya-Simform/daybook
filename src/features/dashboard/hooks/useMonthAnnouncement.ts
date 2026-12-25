import { useState } from "react";

import type { Month } from "@/lib/budgets/months";
import { formatMonth } from "@/lib/date-format";

/**
 * What a live region says when the month changes (F08 flow 7.2): "October 2026". Empty until
 * the first change, so a page load announces nothing. The text follows the month while
 * rendering, React's pattern for state that follows what was read.
 */
export function useMonthAnnouncement(month: Month, dateLocale: string): string {
	const [seen, setSeen] = useState(month);
	const [text, setText] = useState("");
	if (month !== seen) {
		setSeen(month);
		setText(formatMonth(month, { dateLocale }));
	}
	return text;
}
