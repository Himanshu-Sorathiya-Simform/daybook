import "server-only";
import type { ClientBase } from "pg";
import { utcDate } from "@/lib/time";
import { CATALOG } from "../investments/catalog";
import { pricesAfter } from "../investments/prices";

/** How many prices one statement writes. The first run writes about 61,000, and each statement
 * must stay far below the daily pass's 15 seconds. */
const PRICES_PER_STATEMENT = 10_000;

type Row = { key: string; date: string; basePrice: bigint };

/** The last stored price of each catalog asset. The fixture is not in the catalog, so it is
 * never read here and never gains a price (BR-F07-17). */
async function lastPrices(client: ClientBase) {
	const { rows } = await client.query<{
		key: string;
		date: string;
		base_price: string;
	}>(
		`SELECT asset.key, price.date::text AS date, price.base_price
		 FROM unnest($1::text[]) AS asset(key)
		 CROSS JOIN LATERAL (
			SELECT date, base_price FROM app.asset_prices
			WHERE asset_key = asset.key ORDER BY date DESC LIMIT 1
		 ) AS price`,
		[CATALOG.map((asset) => asset.key)],
	);
	return new Map(
		rows.map((row) => [
			row.key,
			{ date: row.date, basePrice: BigInt(row.base_price) },
		]),
	);
}

/** Writes each catalog asset's price for every day from its last stored one to today's UTC date
 * (BR-F07-02, JOB-3), and answers how many it wrote. Prices belong to everyone, so it runs as
 * the system role: as a step of the daily pass, and from `pnpm db:investments` (BR-F07-30).
 *
 * A price that is already there stays as it is, so a repeated or concurrent run changes nothing.
 * The caller owns the transaction. */
export async function catchUpPrices(client: ClientBase, now: Date): Promise<number> {
	const today = utcDate(now);
	const last = await lastPrices(client);
	const missing: Row[] = CATALOG.flatMap((asset) =>
		pricesAfter(asset, last.get(asset.key) ?? null, today).map((price) => ({
			key: asset.key,
			...price,
		})),
	);
	let written = 0;
	for (let start = 0; start < missing.length; start += PRICES_PER_STATEMENT) {
		const rows = missing.slice(start, start + PRICES_PER_STATEMENT);
		const result = await client.query(
			`INSERT INTO app.asset_prices (asset_key, date, base_price)
			 SELECT * FROM unnest($1::text[], $2::date[], $3::bigint[])
			 ON CONFLICT (asset_key, date) DO NOTHING`,
			[
				rows.map((row) => row.key),
				rows.map((row) => row.date),
				rows.map((row) => String(row.basePrice)),
			],
		);
		written += result.rowCount ?? 0;
	}
	return written;
}
