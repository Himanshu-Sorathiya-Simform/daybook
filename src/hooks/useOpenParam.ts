import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { readOpenParam, withoutOpen } from "@/lib/open-param";

/**
 * A page's deep link `?open=<id>` (BR-F05-21, D-593): once the list is known, it hands `onOpen`
 * the item with that id, or `null` for an id that is not in the list, and removes the parameter
 * either way, keeping the rest of the URL. What opening an item means is the page's own. It is
 * read once per id, so a refetch that changes the items does not open it again; a later link
 * starts it afresh.
 */
export function useOpenParam<Item extends { id: string }>(
	items: readonly Item[] | undefined,
	onOpen: (item: Item | null) => void,
) {
	const searchParams = useSearchParams();
	const id = readOpenParam(new URLSearchParams(searchParams.toString()));
	const handled = useRef<string | null>(null);

	useEffect(() => {
		if (id === null) {
			handled.current = null;
			return;
		}
		if (items === undefined || handled.current === id) return;
		handled.current = id;
		onOpen(items.find((item) => item.id === id) ?? null);
		// Next's router starts following the history API in an effect of its own component,
		// which runs after this one on the first render; a microtask later it is listening.
		queueMicrotask(() => {
			window.history.replaceState(
				null,
				"",
				withoutOpen(window.location.href, window.location.origin),
			);
		});
	}, [id, items, onOpen]);
}
