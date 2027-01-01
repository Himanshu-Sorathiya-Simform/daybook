import "server-only";
import { type AssetType, QUANTITY_SCALES } from "@/lib/investments/assets";
import { daysInRange, shiftDays, shiftMonths } from "@/lib/time";
import { CATALOG, type CatalogAsset } from "./catalog";
import { cutDivision, powerOfTen } from "./money";
import { priceOn } from "./prices";
import { seededRandom } from "./random";

/** A trade as the generator makes it. `units` are smallest units: 10^−scale of the asset. */
export type GeneratedTrade = {
	assetKey: string;
	date: string;
	side: "buy" | "sell";
	units: bigint;
};

/** What a user puts into each mutual fund every month, in USD. */
const MONTHLY_AMOUNT = 150;

/** How many units `dollars` buy on `date`: rounded down, and at least one. */
export function unitsBought(
	asset: CatalogAsset,
	date: string,
	dollars: number,
): bigint {
	const scale = QUANTITY_SCALES[asset.type];
	const units = cutDivision(
		BigInt(dollars) * powerOfTen(8 + scale),
		priceOn(asset, date),
	);
	return units > BigInt(0) ? units : BigInt(1);
}

/**
 * The simulated trades of one user (BR-F07-05), the same every time for one `seed` and
 * `onboardedOn`, the profile's first day in its own time zone. They run from the first day of
 * the month 24 months before to the day before onboarding, and come in the order they are drawn,
 * not by date.
 *
 * The order of the draws decides the result, so nothing here may move: the picks, then the
 * stocks, the ETFs and the crypto, then the two sells. The funds draw nothing. This is not the
 * order the page shows the types in.
 */
export function generatePortfolio(
	seed: string,
	onboardedOn: string,
): GeneratedTrade[] {
	const random = seededRandom(`portfolio:${seed}`);
	const draw = (count: number) => random() % count;
	const start = shiftMonths(`${onboardedOn.slice(0, 7)}-01`, -24);
	const last = shiftDays(onboardedOn, -1);
	const dateBetween = (from: string, to: string) =>
		shiftDays(from, draw(daysInRange(from, to)));
	const trades: GeneratedTrade[] = [];

	const pick = (type: AssetType, count: number): CatalogAsset[] => {
		const left = CATALOG.filter((asset) => asset.type === type);
		return Array.from(
			{ length: count },
			() => left.splice(draw(left.length), 1)[0]!,
		);
	};
	const buy = (asset: CatalogAsset, date: string, dollars: number) =>
		trades.push({
			assetKey: asset.key,
			date,
			side: "buy",
			units: unitsBought(asset, date, dollars),
		});
	/** Sells `share` of what is held of `asset`, after its last buy and at most `months` back.
	 * There is no such day when the last buy is on the last day. */
	const sell = (
		asset: CatalogAsset,
		[numerator, denominator]: readonly [number, number],
		months: number,
	) => {
		const buys = trades.filter((trade) => trade.assetKey === asset.key);
		const afterBuys = shiftDays(
			buys.reduce(
				(latest, { date }) => (date > latest ? date : latest),
				start,
			),
			1,
		);
		const recent = shiftMonths(onboardedOn, -months);
		const from = afterBuys > recent ? afterBuys : recent;
		if (from > last) return;
		const date = dateBetween(from, last);
		const held = buys.reduce((sum, { units }) => sum + units, BigInt(0));
		const units = cutDivision(held * BigInt(numerator), BigInt(denominator));
		if (units > BigInt(0))
			trades.push({ assetKey: asset.key, date, side: "sell", units });
	};

	const stocks = pick("stock", 2);
	const etfs = pick("etf", 2);
	const [crypto] = pick("crypto", 1) as [CatalogAsset];
	const funds = pick("mutual_fund", 2);

	for (const asset of [...stocks, ...etfs]) {
		const count = 3 + draw(3);
		for (let index = 0; index < count; index++) {
			const date = dateBetween(start, last);
			buy(asset, date, 300 + draw(1201));
		}
	}
	for (let index = 0; index < 4; index++) {
		const date = dateBetween(start, last);
		buy(crypto, date, 100 + draw(301));
	}
	sell(crypto, [3, 10], 6);
	sell(stocks[0]!, [1, 2], 9);
	for (const fund of funds)
		for (
			let date = `${start.slice(0, 7)}-05`;
			date <= last;
			date = shiftMonths(date, 1)
		)
			buy(fund, date, MONTHLY_AMOUNT);
	return trades;
}
