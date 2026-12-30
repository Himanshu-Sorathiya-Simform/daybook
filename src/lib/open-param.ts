/** The query parameters that open something on a page. The page reads one once, then removes it. */

/** Selects one item of a page's list: `/subscriptions?open=<id>` (BR-F05-21), `/goals?open=<id>`
 * (D-687). */
export const OPEN_PARAM = "open";

/** The Goals page with this Goal selected (D-687, D-696, D-712). */
export const goalHref = (id: string): string =>
	`/goals?${OPEN_PARAM}=${encodeURIComponent(id)}`;

/** Opens the dialog that chooses the editable Goals (BR-F06-15, D-703). */
export const CHOOSE_PARAM = "choose";
/** Where the lapse banner of every other page leads. */
export const CHOOSE_GOALS_PATH = `/goals?${CHOOSE_PARAM}=1`;

/** The value of the parameter `name`, or `null` when there is none or it is empty. */
export function readLinkParam(params: URLSearchParams, name: string): string | null {
	const value = params.get(name);
	return value === null || value === "" ? null : value;
}

/** The page's own URL with `name` removed and every other parameter and the hash kept. */
export function withoutLinkParam(
	href: string,
	origin: string,
	name: string,
): string {
	const url = new URL(href, origin);
	url.searchParams.delete(name);
	return `${url.pathname}${url.search}${url.hash}`;
}
