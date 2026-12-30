import { OPEN_PARAM } from "@/lib/open-param";
import { useLinkParam } from "./useLinkParam";

/**
 * A page's deep link `?open=<id>` (BR-F05-21, D-593): once the list is known, it hands `onOpen`
 * the item with that id, or `null` for an id that is not in the list, and removes the parameter
 * either way (`useLinkParam`). What opening an item means is the page's own. A refetch that
 * changes the items does not open it again.
 */
export function useOpenParam<Item extends { id: string }>(
	items: readonly Item[] | undefined,
	onOpen: (item: Item | null) => void,
) {
	useLinkParam(OPEN_PARAM, items !== undefined, (id) =>
		onOpen(items?.find((item) => item.id === id) ?? null),
	);
}
