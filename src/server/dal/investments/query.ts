import "server-only";
import { COMPARE_ASSETS, type CompareAsset } from "@/lib/investments/answers";
import { type DatesChoice, type Range, RANGES } from "@/lib/investments/ranges";
import { isIsoDate } from "@/lib/time";
import { badParams, single } from "../transactions/query";

/** The dates of every investment endpoint (F07 section 11, D-724): `range` alone, or `from` and
 * `to` together. What is wrong is added to `refused`, in this order, and the
 * answer is then not to be used. */
function readDates(query: URLSearchParams, refused: string[]): DatesChoice {
	const range = single(query, "range");
	const days = { from: single(query, "from"), to: single(query, "to") };
	const dated = days.from !== undefined || days.to !== undefined;

	// Both forms at once, neither of them, or a range that is none.
	const known = (RANGES as readonly (string | null | undefined)[]).includes(range);
	if (dated ? range !== undefined : !known) refused.push("range");
	if (!dated) return { range: range as Range };

	const { from, to } = days;
	if (!from || !isIsoDate(from)) refused.push("from");
	if (!to || !isIsoDate(to)) refused.push("to");
	return { from: from as string, to: to as string };
}

/** The dates of a request, or 400 `bad_request` naming each parameter that is missing, repeated,
 * unknown or no date. A `from` after `to` is refused once `to` is cut to today, by
 * `loadPortfolio`. Unknown names are ignored (D-458). */
export function readDatesQuery(query: URLSearchParams): DatesChoice {
	const refused: string[] = [];
	const dates = readDates(query, refused);
	if (refused.length > 0) throw badParams(refused);
	return dates;
}

/** `GET /api/investments/series`'s query: the dates, and `compare`, one of two assets, when the
 * same money elsewhere is wanted (BR-F07-24). */
export function readSeriesQuery(query: URLSearchParams): {
	dates: DatesChoice;
	compare: CompareAsset | undefined;
} {
	const refused: string[] = [];
	const dates = readDates(query, refused);
	const compare = single(query, "compare");
	if (
		compare !== undefined
		&& !(COMPARE_ASSETS as readonly (string | null)[]).includes(compare)
	)
		refused.push("compare");
	if (refused.length > 0) throw badParams(refused);
	return { dates, compare: compare as CompareAsset | undefined };
}
