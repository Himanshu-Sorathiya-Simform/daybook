import type { ClientBase } from "pg";

import { QUANTITY_SCALES } from "@/lib/investments/assets";
import { CATALOG } from "../../../investments/catalog";
import { generatePortfolio } from "../../../investments/generate";

/** What the portfolio tests share: a user's stored trades and the generated ones, written alike. */

export type StoredTrade = {
	asset_key: string;
	trade_date: string;
	side: string;
	quantity: string;
};

const inOrder = (trades: StoredTrade[]) =>
	trades.sort((a, b) => {
		const [first, second] = [JSON.stringify(a), JSON.stringify(b)];
		if (first === second) return 0;
		return first < second ? -1 : 1;
	});

/** The user's stored trades, in one fixed order. */
export async function storedTrades(
	client: ClientBase,
	userId: string,
): Promise<StoredTrade[]> {
	const { rows } = await client.query<StoredTrade>(
		`SELECT asset_key, trade_date::text, side, quantity FROM app.investment_trades
		 WHERE user_id = $1`,
		[userId],
	);
	return inOrder(rows);
}

/** What `generatePortfolio` gives for `seed`, as the table would hold it. */
export function generatedTrades(seed: string, onboardedOn: string): StoredTrade[] {
	return inOrder(
		generatePortfolio(seed, onboardedOn).map((trade) => {
			const scale =
				QUANTITY_SCALES[
					CATALOG.find((asset) => asset.key === trade.assetKey)!.type
				];
			const digits = String(trade.units).padStart(scale + 1, "0");
			const cut = digits.length - scale;
			const quantity = `${digits.slice(0, cut)}.${digits.slice(cut)}`;
			return {
				asset_key: trade.assetKey,
				trade_date: trade.date,
				side: trade.side,
				// Without closing zeros, and without the point when nothing follows it.
				quantity: quantity.replace(/\.?0*$/, ""),
			};
		}),
	);
}
