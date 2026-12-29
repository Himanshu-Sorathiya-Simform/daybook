/** The query parameter of a deep link that selects one item of a page's list:
 * `/subscriptions?open=<id>` (BR-F05-21), `/goals?open=<id>` (D-687). */
export const OPEN_PARAM = "open";

/** The id in `?open=`, or `null` when there is none or it is empty. */
export function readOpenParam(params: URLSearchParams): string | null {
	const id = params.get(OPEN_PARAM);
	return id === null || id === "" ? null : id;
}

/** The page's own URL with `open` removed and every other parameter and the hash kept. */
export function withoutOpen(href: string, origin: string): string {
	const url = new URL(href, origin);
	url.searchParams.delete(OPEN_PARAM);
	return `${url.pathname}${url.search}${url.hash}`;
}
