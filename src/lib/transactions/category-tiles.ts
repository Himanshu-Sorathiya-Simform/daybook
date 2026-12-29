import type { CategoryKey } from "@/lib/categories";

import { categoriesFor, type TxnType } from "./model";

/** How many category tiles show before "+ N more" (BR-F03-75). */
const TOP_TILES = 7;

export type TopTiles = {
	tiles: CategoryKey[];
	/** How many the collapsed tiles leave out: "+ 8 more". Zero when every category shows
	 * at once. */
	rest: number;
};

/**
 * The category tiles (BR-F03-75, D-550): the type's 7 most used categories in the order of
 * `/api/payees`'s `categories`, filled up in CAT order. Expanded, the rest follow in CAT
 * order, and a choice among them stays where it is. Collapsed, a chosen category outside the
 * 7 shows after them.
 */
export function categoryTiles(
	type: TxnType,
	used: readonly { key: CategoryKey }[] | undefined,
	chosen: CategoryKey | null,
	expanded: boolean,
): TopTiles {
	const all = categoriesFor(type);
	const fromUse = (used ?? [])
		.map(({ key }) => key)
		.filter((key) => all.includes(key));
	const top = [...fromUse, ...all.filter((key) => !fromUse.includes(key))].slice(
		0,
		TOP_TILES,
	);
	const rest = all.filter((key) => !top.includes(key));
	if (expanded) return { tiles: [...top, ...rest], rest: rest.length };
	const extra = chosen !== null && rest.includes(chosen) ? [chosen] : [];
	return { tiles: [...top, ...extra], rest: rest.length - extra.length };
}
