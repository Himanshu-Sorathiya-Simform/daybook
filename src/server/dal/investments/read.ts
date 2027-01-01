import "server-only";
import { firstDayOf, lastDayOf, type Month } from "@/lib/budgets/months";
import type { DashboardInvestments } from "@/lib/dashboard/answers";
import type {
	AssetAnswer,
	CompareAsset,
	HoldingsAnswer,
	InvestmentsBase,
	SeriesAnswer,
	SummaryAnswer,
	TradesAnswer,
} from "@/lib/investments/answers";
import { type DatesChoice, ORIGIN_DATE } from "@/lib/investments/ranges";
import { ApiError } from "../../api/errors";
import { assetFigures } from "../../investments/figures/asset";
import {
	asOfPriceDate,
	namesOf,
	type PortfolioData,
	tradedBy,
} from "../../investments/figures/portfolio";
import { holdingRows } from "../../investments/figures/positions";
import { portfolioSeries } from "../../investments/figures/series";
import { portfolioFigures } from "../../investments/figures/summary";
import { tradeMonths } from "../../investments/figures/trades";
import type { ProfiledContext } from "../context";
import type { Tx } from "../with-user";
import { loadPortfolio } from "./load";

/** The reads behind each investment endpoint (F07 section 11). Each loads the user's portfolio
 * in the request's one transaction, and pure functions work out every figure (BR-F07-16). */

/** The currency, and the price date the answer goes stale by. `also` is a compared asset, which
 * is valued only when there is money to compare. */
function baseOf(
	data: PortfolioData,
	to: string,
	also?: CompareAsset,
): InvestmentsBase {
	const traded = tradedBy(data, to);
	const valued = also && traded.size > 0 ? [...traded, also] : traded;
	return {
		currency: data.currency,
		asOfPriceDate: asOfPriceDate(data, valued, to),
	};
}

/** `GET /api/investments/summary`: the figures of the range and the names of what moved it. */
export async function investmentSummary(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
): Promise<SummaryAnswer> {
	const { data, dates } = await loadPortfolio(tx, ctx, choice);
	const figures = portfolioFigures(data, dates);
	return {
		...figures,
		assets: namesOf(
			data,
			figures.contributions.map((each) => each.assetKey),
		),
		...baseOf(data, dates.to),
	};
}

/** `GET /api/investments/series`: every day, month and trade of the range, and with `compare`
 * the same money in that asset. */
export async function investmentSeries(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
	compare?: CompareAsset,
): Promise<SeriesAnswer> {
	const { data, dates } = await loadPortfolio(tx, ctx, choice, { compare });
	const series = portfolioSeries(data, dates, compare);
	return {
		...series,
		assets: namesOf(data, [
			...series.trades.map((trade) => trade.assetKey),
			...(compare && data.trades.length > 0 ? [compare] : []),
		]),
		...baseOf(data, dates.to, compare),
	};
}

/** `GET /api/investments/holdings`: what is held at the end of the range. */
export async function investmentHoldings(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
): Promise<HoldingsAnswer> {
	const { data, dates } = await loadPortfolio(tx, ctx, choice);
	return { ...dates, items: holdingRows(data, dates), ...baseOf(data, dates.to) };
}

/** `GET /api/investments/assets/[key]`: one asset the user has traded. Any other key is 404, a
 * known one too, so it says nothing about what exists. */
export async function investmentAsset(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
	assetKey: string,
): Promise<AssetAnswer> {
	const { data, dates } = await loadPortfolio(tx, ctx, choice, {
		asset: assetKey,
	});
	const figures = assetFigures(data, assetKey, dates);
	if (!figures) throw new ApiError("not_found");
	return {
		...figures,
		currency: data.currency,
		asOfPriceDate: asOfPriceDate(data, [assetKey], dates.to),
	};
}

/** `GET /api/investments/trades`: every buy and sell up to the end of the range, by month. */
export async function investmentTrades(
	tx: Tx,
	ctx: ProfiledContext,
	choice: DatesChoice,
): Promise<TradesAnswer> {
	const { data, dates } = await loadPortfolio(tx, ctx, choice);
	return {
		to: dates.to,
		months: tradeMonths(data, dates.to),
		assets: namesOf(data, tradedBy(data, dates.to)),
		...baseOf(data, dates.to),
	};
}

/** The dashboard's portfolio in `month`, through today (F08, BR-F08-15), or `null` for a user
 * without a trade (BR-F07-29), and in a month before the first price: the dashboard opens months
 * from 2000 on. */
export async function investmentsInMonth(
	tx: Tx,
	ctx: ProfiledContext,
	month: Month,
): Promise<DashboardInvestments | null> {
	const [from, to] = [firstDayOf(month), lastDayOf(month)];
	if (to < ORIGIN_DATE) return null;
	const { data, dates } = await loadPortfolio(tx, ctx, { from, to });
	if (data.trades.length === 0) return null;
	const { valueMinor, changeMinor, twrTenths } = portfolioFigures(data, dates);
	return {
		valueMinor,
		changeMinor,
		twrTenths,
		asOfPriceDate: baseOf(data, dates.to).asOfPriceDate,
		series: portfolioSeries(data, dates).points.map((point) => ({
			date: point.date,
			valueMinor: point.valueMinor,
		})),
	};
}
