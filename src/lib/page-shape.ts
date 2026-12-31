/** What a page built on one whole list has to show (F05 and F06, section 6): `failed` is a
 * failed load, or no connection with nothing saved; `isEmpty` a list with nothing in it;
 * `showPanel` a list with something. */
export function pageShape(
	list: { items: readonly unknown[] } | undefined,
	loadFailed: boolean,
): { failed: boolean; isEmpty: boolean; showPanel: boolean } {
	const isEmpty = list?.items.length === 0;
	return {
		failed: list === undefined && loadFailed,
		isEmpty,
		showPanel: list !== undefined && !isEmpty,
	};
}
