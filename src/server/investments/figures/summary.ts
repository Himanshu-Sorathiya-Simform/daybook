import "server-only";
import { compareCodeUnits } from "@/lib/compare";
import type {
	Contribution,
	PortfolioFigures,
	TypeShare,
} from "@/lib/investments/answers";
import { ASSET_TYPES } from "@/lib/investments/assets";
import type { DateRange } from "@/lib/investments/ranges";
import {
	changeIn,
	investedBy,
	onlyAsset,
	type PortfolioData,
	tenthsOf,
	toNumber,
	tradedBy,
	ZERO,
} from "./portfolio";
import { type Position, positionsAt } from "./positions";
import { timeWeightedReturn } from "./returns";

/** Each type's part of `total`, in the page's order, without the types worth nothing
 * (BR-F07-12). */
function allocationOf(
	{ assets }: PortfolioData,
	positions: readonly Position[],
	total: bigint,
): TypeShare[] {
	return ASSET_TYPES.flatMap((type) => {
		const value = positions
			.filter(({ assetKey }) => assets.get(assetKey)!.type === type)
			.reduce((sum, position) => sum + position.value, ZERO);
		const shareTenths = tenthsOf(value, total);
		return value === ZERO || shareTenths === null ?
				[]
			:	[{ type, valueMinor: toNumber(value), shareTenths }];
	});
}

/** What each asset added to the change of a range (BR-F07-23): the largest gain first, the
 * largest loss last, ties by key, and none that added nothing. They add up to the change. */
export function contributionsIn(
	data: PortfolioData,
	range: DateRange,
): Contribution[] {
	return [...tradedBy(data, range.to)]
		.map((assetKey) => ({
			assetKey,
			changeMinor: toNumber(changeIn(onlyAsset(data, assetKey), range).change),
		}))
		.filter(({ changeMinor }) => changeMinor !== 0)
		.sort(
			(a, b) =>
				b.changeMinor - a.changeMinor
				|| compareCodeUnits(a.assetKey, b.assetKey),
		);
}

/** Every figure of the page's summary and the dashboard's widget for a range (F07 section 11).
 * The range ends today or before it. Without a trade each figure is 0 or `null` (BR-F07-29). */
export function portfolioFigures(
	data: PortfolioData,
	{ from, to }: DateRange,
): PortfolioFigures {
	const { start, end, bought, sold, net, change } = changeIn(data, { from, to });
	const positions = positionsAt(data, to);
	const sumOf = (pick: (position: Position) => bigint) =>
		positions.reduce((sum, position) => sum + pick(position), ZERO);
	const cost = sumOf((position) => position.cost);
	return {
		from,
		to,
		valueMinor: toNumber(end),
		startValueMinor: toNumber(start),
		boughtMinor: toNumber(bought),
		soldMinor: toNumber(sold),
		netFlowsMinor: toNumber(net),
		changeMinor: toNumber(change),
		changeTenths: tenthsOf(change, start),
		twrTenths: timeWeightedReturn(data, { from, to }),
		costMinor: toNumber(cost),
		gainMinor: toNumber(end - cost),
		gainTenths: tenthsOf(end - cost, cost),
		realizedMinor: toNumber(sumOf((position) => position.realized)),
		investedMinor: toNumber(investedBy(data, to)),
		dayChangeMinor:
			to === data.today ?
				toNumber(changeIn(data, { from: to, to }).change)
			:	null,
		allocation: allocationOf(data, positions, end),
		contributions: contributionsIn(data, { from, to }),
		firstTradeDate: data.trades[0]?.date ?? null,
	};
}
