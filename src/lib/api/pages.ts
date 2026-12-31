import { apiFetch } from "@/lib/api/client";
import type { ListAnswer } from "@/lib/transactions/answers";
import { MAX_LIMIT, type Transaction } from "@/lib/transactions/model";

/** The most pages one read follows: 5,000 rows, far past the 520 charges of a weekly
 * Subscription's ten years. Reaching it means the cursors loop, which is a bug. */
export const MAX_PAGES = 50;

/** Rows per request when a whole set is read (BR-F05-48). */
export const ROWS_PER_PAGE = MAX_LIMIT;

/**
 * One page of F03's list for a whole set (BR-F05-48): the filter in BR-F03-33's order, then
 * `group=none`, which drops the group totals these reads never use, the page size and the
 * cursor. The sort stays at its default, so a cursor made for one page fits the next. Each
 * pair of `filter` is already encoded.
 */
export function rowsPagePath(
	filter: readonly string[],
	cursor: string | null,
): string {
	const pairs = [...filter, "group=none", `limit=${ROWS_PER_PAGE}`];
	if (cursor !== null) pairs.push(`cursor=${encodeURIComponent(cursor)}`);
	return `/api/transactions?${pairs.join("&")}`;
}

/**
 * Every row of an F03 list, by following `nextCursor` until it is null (BR-F05-48, D-617).
 * `pathFor` writes the request for a cursor, `null` for the first page. The walk fails as a
 * whole when any page fails, so a count is never taken from part of a set, and it stops as
 * soon as `signal` aborts. A cursor met twice, or more than `MAX_PAGES` pages, throws.
 */
export async function fetchEveryPage(
	pathFor: (cursor: string | null) => string,
	signal: AbortSignal,
): Promise<Transaction[]> {
	const rows: Transaction[] = [];
	const seen = new Set<string>();
	let cursor: string | null = null;
	for (let page = 0; page < MAX_PAGES; page += 1) {
		const answer: ListAnswer = await apiFetch<ListAnswer>(pathFor(cursor), {
			signal,
		});
		rows.push(...answer.items);
		if (answer.nextCursor === null) return rows;
		if (seen.has(answer.nextCursor)) {
			throw new RangeError("A list's cursors went in a circle.");
		}
		seen.add(answer.nextCursor);
		cursor = answer.nextCursor;
	}
	throw new RangeError(`A list ran past ${MAX_PAGES} pages.`);
}
