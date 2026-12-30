import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { readLinkParam, withoutLinkParam } from "@/lib/open-param";

/**
 * A parameter of a link that opens something on the page. Once `isReady`, it hands `onValue` its
 * value and removes it, keeping the rest of the URL. It is read once per value, so a render
 * before the router has dropped it does not open the same thing again; a later link starts it
 * afresh.
 */
export function useLinkParam(
	name: string,
	isReady: boolean,
	onValue: (value: string) => void,
) {
	const searchParams = useSearchParams();
	const value = readLinkParam(new URLSearchParams(searchParams.toString()), name);
	const handled = useRef<string | null>(null);

	useEffect(() => {
		if (value === null) {
			handled.current = null;
			return;
		}
		if (!isReady || handled.current === value) return;
		handled.current = value;
		onValue(value);
		// Next's router starts following the history API in an effect of its own component,
		// which runs after this one on the first render; a microtask later it is listening.
		queueMicrotask(() => {
			window.history.replaceState(
				null,
				"",
				withoutLinkParam(window.location.href, window.location.origin, name),
			);
		});
	}, [name, value, isReady, onValue]);
}
