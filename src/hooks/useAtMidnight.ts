import { useEffect, useEffectEvent } from "react";

import { msUntilMidnight } from "@/lib/time";

/**
 * Calls `onMidnight` with `id` at the next midnight in `timezone`, counted from when that `id`
 * first showed. A page's notice ends then, so an Undo keeps the date of its write (BR-F05-33,
 * D-597). A new `id` starts its own count and drops the one before it; `null` counts nothing.
 */
export function useAtMidnight(
	id: number | null,
	timezone: string,
	onMidnight: (id: number) => void,
) {
	const end = useEffectEvent(onMidnight);
	useEffect(() => {
		if (id === null) return;
		const timer = setTimeout(
			() => end(id),
			msUntilMidnight(new Date(), timezone),
		);
		return () => clearTimeout(timer);
	}, [id, timezone]);
}
