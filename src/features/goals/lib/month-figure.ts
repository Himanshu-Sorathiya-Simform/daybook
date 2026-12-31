/** One figure of a month as far as it is known: `"loading"`, or `null` when its read failed, which
 * leaves its line out (BR-F06-49). */
export type MonthFigure = number | "loading" | null;

/** The figure `pick` takes from a month's read. Offline with nothing read, it is not known. */
export function monthFigure<Data>(
	query: { data: Data | undefined; isError: boolean; fetchStatus: string },
	pick: (data: Data) => number,
): MonthFigure {
	if (query.data !== undefined) return pick(query.data);
	return query.isError || query.fetchStatus === "paused" ? null : "loading";
}
