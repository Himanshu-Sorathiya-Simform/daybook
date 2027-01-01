import "server-only";
import type { AssetFigures } from "@/lib/investments/answers";
import type { DateRange } from "@/lib/investments/ranges";
import { powerOfTen } from "../money";
import { datesIn } from "../prices";
import {
	changeIn,
	onlyAsset,
	type PortfolioData,
	scaleOf,
	toNumber,
	worth,
} from "./portfolio";
import { holdingsAt } from "./positions";
import { newestTrades } from "./trades";

/** One asset over a range (BR-F07-27), or `null` when the user has never traded it. Its share is
 * of the whole portfolio, so `data` holds every trade. */
export function assetFigures(
	data: PortfolioData,
	assetKey: string,
	{ from, to }: DateRange,
): AssetFigures | null {
	const own = onlyAsset(data, assetKey);
	const [first] = own.trades;
	if (!first) return null;
	const asset = data.assets.get(assetKey)!;
	const one = powerOfTen(scaleOf(asset.type));
	return {
		from,
		to,
		asset,
		holding:
			holdingsAt(data, to).find((holding) => holding.assetKey === assetKey)
			?? null,
		changeMinor: toNumber(changeIn(own, { from, to }).change),
		prices: datesIn(first.date, to).map((date) => ({
			date,
			priceMinor: toNumber(worth(data, assetKey, one, date)),
		})),
		trades: newestTrades(own, to),
	};
}
