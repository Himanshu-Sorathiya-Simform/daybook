// @vitest-environment node
import { describe, expect, test } from "vitest";

import { CURRENCY_EXPONENTS, type CurrencyCode } from "@/lib/currency";
import { type DateRange, resolveDates } from "@/lib/investments/ranges";
import { assetFigures } from "../asset";
import { holdingsAt } from "../positions";
import { portfolioSeries } from "../series";
import { portfolioFigures } from "../summary";
import { tradeMonths } from "../trades";
import { generated } from "./portfolios";

const RANGES: DateRange[] = [
	{ from: "2025-11-03", to: "2026-11-02" },
	{ from: "2024-09-05", to: "2026-11-02" },
	{ from: "2024-06-10", to: "2025-01-15" },
	{ from: "2026-08-05", to: "2026-08-05" },
	{ from: "2026-02-10", to: "2026-09-20" },
	{ from: "2024-07-01", to: "2024-08-15" },
];
const SEEDS = Array.from({ length: 8 }, (_, index) => `sums-${index}`);

const sum = <T>(items: readonly T[], pick: (item: T) => number) =>
	items.reduce((total, item) => total + pick(item), 0);

// AC-F07-15: exact to the minor unit, whatever was rounded on the way.
describe.each(Object.keys(CURRENCY_EXPONENTS) as CurrencyCode[])(
	"the sums that always hold, in %s",
	(currency) => {
		const portfolios = SEEDS.map((seed) => generated(seed, currency));
		const cases = portfolios.flatMap((data) =>
			RANGES.map((range) => ({
				data,
				range,
				figures: portfolioFigures(data, range),
			})),
		);

		test("start + bought − sold + change = value", () => {
			for (const { figures } of cases) {
				expect(figures.netFlowsMinor).toBe(
					figures.boughtMinor - figures.soldMinor,
				);
				expect(
					figures.startValueMinor
						+ figures.netFlowsMinor
						+ figures.changeMinor,
				).toBe(figures.valueMinor);
			}
		});

		// AC-F07-06
		test("`all` starts with nothing, so its change has no percentage", () => {
			for (const data of portfolios) {
				const range = resolveDates(
					{ range: "all" },
					"2026-11-02",
					data.trades[0]!.date,
				)!;
				const figures = portfolioFigures(data, range);
				expect(figures.startValueMinor).toBe(0);
				expect(figures.changeTenths).toBeNull();
				expect(figures.twrTenths).not.toBeNull();
			}
		});

		test("the contributions add up to the change", () => {
			for (const { figures } of cases) {
				expect(sum(figures.contributions, (each) => each.changeMinor)).toBe(
					figures.changeMinor,
				);
				expect(figures.contributions.every((each) => each.changeMinor)).toBe(
					true,
				);
			}
		});

		test("unrealized + realized gain = value − money put in", () => {
			for (const { figures } of cases)
				expect(figures.gainMinor + figures.realizedMinor).toBe(
					figures.valueMinor - figures.investedMinor,
				);
		});

		test("the months add up to the range, and the last one ends at its value", () => {
			for (const { data, range, figures } of cases) {
				const { months, points } = portfolioSeries(data, range);
				expect(sum(months, (each) => each.boughtMinor)).toBe(
					figures.boughtMinor,
				);
				expect(sum(months, (each) => each.soldMinor)).toBe(
					figures.soldMinor,
				);
				expect(sum(months, (each) => each.changeMinor)).toBe(
					figures.changeMinor,
				);
				expect(months.at(-1)!.valueMinor).toBe(figures.valueMinor);
				expect(points.at(-1)).toEqual({
					date: range.to,
					valueMinor: figures.valueMinor,
					investedMinor: figures.investedMinor,
				});
			}
		});

		// AC-F07-08
		test("the holdings and the types add up to the summary", () => {
			for (const { data, range, figures } of cases) {
				const holdings = holdingsAt(data, range.to);
				expect(sum(holdings, (each) => each.valueMinor)).toBe(
					figures.valueMinor,
				);
				expect(sum(holdings, (each) => each.costMinor)).toBe(
					figures.costMinor,
				);
				expect(sum(holdings, (each) => each.gainMinor)).toBe(
					figures.gainMinor,
				);
				expect(sum(holdings, (each) => each.realizedMinor)).toBe(
					figures.realizedMinor,
				);
				expect(sum(figures.allocation, (each) => each.valueMinor)).toBe(
					figures.valueMinor,
				);
			}
		});

		test("each asset alone adds up to its contribution and its holding", () => {
			for (const { data, range, figures } of cases) {
				const holdings = holdingsAt(data, range.to);
				for (const key of new Set(
					data.trades.map((trade) => trade.assetKey),
				)) {
					const own = assetFigures(data, key, range)!;
					expect(own.changeMinor).toBe(
						figures.contributions.find((each) => each.assetKey === key)
							?.changeMinor ?? 0,
					);
					expect(own.holding).toEqual(
						holdings.find((each) => each.assetKey === key) ?? null,
					);
				}
			}
		});

		test("the months of buys and sells add up to the money put in", () => {
			for (const { data, range, figures } of cases) {
				const months = tradeMonths(data, range.to);
				expect(
					sum(months, (each) => each.boughtMinor)
						- sum(months, (each) => each.soldMinor),
				).toBe(figures.investedMinor);
			}
		});

		test("the return of a range is its parts' returns multiplied, near enough", () => {
			for (const data of portfolios) {
				const part = (from: string, to: string) =>
					1 + portfolioFigures(data, { from, to }).twrTenths! / 1_000;
				const whole = part("2025-11-03", "2026-11-02");
				const parts =
					part("2025-11-03", "2026-04-17")
					* part("2026-04-18", "2026-11-02");
				expect(Math.abs(whole - parts)).toBeLessThan(0.004);
			}
		});
	},
);
