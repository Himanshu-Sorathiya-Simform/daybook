/** The four types of asset, in the order the page always shows them (F07, BR-F07-12). The
 * portfolio generator draws in an order of its own (BR-F07-05). */
export const ASSET_TYPES = ["stock", "etf", "mutual_fund", "crypto"] as const;

export type AssetType = (typeof ASSET_TYPES)[number];

/** The decimal places a quantity of each type may have (F07 section 3): stocks and ETFs are
 * held in whole units. */
export const QUANTITY_SCALES = {
	stock: 0,
	etf: 0,
	mutual_fund: 3,
	crypto: 8,
} as const satisfies Record<AssetType, number>;
