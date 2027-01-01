import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { QUANTITY_SCALES } from "@/lib/investments/assets";
import { investmentTrades } from "../../db/schema";
import { CATALOG } from "../../investments/catalog";
import { generatePortfolio } from "../../investments/generate";
import { unitsText } from "../../investments/units";
import type { Tx } from "../with-user";

const SCALE_OF = new Map(
	CATALOG.map((asset) => [asset.key, QUANTITY_SCALES[asset.type]]),
);

/** Writes a user's whole portfolio in one statement and answers how many trades it has
 * (BR-F07-04). `seed` is the user's id, or a scenario account's email (F15), and `onboardedOn`
 * the profile's first day in its own time zone. The caller has made sure there is none yet: two
 * calls would write it twice. */
export async function seedPortfolio(
	tx: Tx,
	{
		userId,
		seed,
		onboardedOn,
		now,
	}: { userId: string; seed: string; onboardedOn: string; now: Date },
): Promise<number> {
	const trades = generatePortfolio(seed, onboardedOn);
	await tx.insert(investmentTrades).values(
		trades.map(({ assetKey, date, side, units }) => ({
			id: randomUUIDv7(),
			userId,
			createdAt: now,
			updatedAt: now,
			assetKey,
			tradeDate: date,
			side,
			quantity: unitsText(units, SCALE_OF.get(assetKey)!),
		})),
	);
	return trades.length;
}
