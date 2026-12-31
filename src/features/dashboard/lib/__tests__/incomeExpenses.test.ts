import { describe, expect, test } from "vitest";

import { incomeExpensesView, INCOME_HEIGHT, monthHref } from "../incomeExpenses";
import { WIDGET_TEXT } from "../messages";
import { dashboardAnswer } from "./fixtures";

const IN = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
} as const;

type Series = { name: string; type: string; data: (number | { value: number })[] };
const series = (option: unknown) => (option as { series: Series[] }).series;

describe("the Income vs expenses chart on golden October (BR-F08-12, AC-F08-33)", () => {
	const view = incomeExpensesView(dashboardAnswer(), IN);

	test("is two bar series, Income first, then Spending", () => {
		const [income, spending] = series(view.option);
		expect(income).toMatchObject({ name: "Income", type: "bar" });
		expect(spending).toMatchObject({ name: "Spending", type: "bar" });
	});

	test("holds the 12 months ending October, with September and October's figures", () => {
		const [income, spending] = series(view.option);
		expect(income?.data).toHaveLength(12);
		expect(income?.data.slice(-2)).toEqual([9700000, 8500000]);
		expect(spending?.data.slice(-2)).toEqual([2804900, 3116800]);
		expect(income?.data.slice(0, 10).every((value) => value === 0)).toBe(true);
	});

	test("names the months, 12 of them, under the bars", () => {
		const axes = (view.option as { xAxis: { data: string[] }[] }).xAxis;
		expect(axes[1]?.data).toEqual([
			"Nov",
			"Dec",
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sept",
			"Oct",
		]);
	});

	test("has no value axis and names no colour", () => {
		const { yAxis } = view.option as { yAxis: { show: boolean } };
		expect(yAxis.show).toBe(false);
		expect(JSON.stringify(view.option)).not.toMatch(
			/#[0-9a-f]{3,8}|rgb|"color"|"fill"/i,
		);
	});

	test("the label is the one the spec words, which points to the table", () => {
		expect(view.label).toBe(
			"Income and spending for the last 12 months. View as table for figures.",
		);
		expect(view.label).toBe(WIDGET_TEXT.incomeChartLabel);
	});

	test("reserves 232 px, which is what the skeleton draws", () => {
		expect(INCOME_HEIGHT).toBe(232);
	});

	test("the tooltip names the month and both figures", () => {
		const tooltip = (
			view.option as {
				tooltip: { formatter: (params: unknown) => string };
			}
		).tooltip;
		expect(tooltip.formatter([{ dataIndex: 11 }])).toBe(
			"October 2026<br/>Income ₹85,000.00<br/>Spending ₹31,168.00",
		);
		expect(tooltip.formatter([{ dataIndex: 10 }, { dataIndex: 10 }])).toBe(
			"September 2026<br/>Income ₹97,000.00<br/>Spending ₹28,049.00",
		);
	});

	test("the tooltip says nothing for a place with no month", () => {
		const tooltip = (
			view.option as {
				tooltip: { formatter: (params: unknown) => string };
			}
		).tooltip;
		expect(tooltip.formatter([{ dataIndex: 40 }])).toBe("");
		expect(tooltip.formatter([])).toBe("");
	});
});

describe("negative spending (BR-F08-12)", () => {
	const answer = dashboardAnswer();
	const months = answer.incomeExpenses.map((entry) =>
		entry.month === "2026-10" ? { ...entry, outMinor: -150000 } : entry,
	);
	const view = incomeExpensesView({ ...answer, incomeExpenses: months }, IN);

	test("is kept negative, so the bar is drawn below zero", () => {
		const [, spending] = series(view.option);
		expect(spending?.data.at(-1)).toMatchObject({ value: -150000 });
	});

	test("rounds the corners that face away from the axis", () => {
		const [income, spending] = series(view.option);
		expect(spending?.data.at(-1)).toMatchObject({
			itemStyle: { borderRadius: [0, 0, 3, 3] },
		});
		expect(spending?.data.at(-2)).toBe(2804900);
		expect(income?.data.at(-1)).toBe(8500000);
	});
});

describe("View as table's rows (BR-F08-12)", () => {
	const { rows } = incomeExpensesView(dashboardAnswer(), IN);

	test("lists the 12 months, oldest first, each with Income and Spending", () => {
		expect(rows).toHaveLength(12);
		expect(rows[0]).toEqual({
			key: "2025-11",
			head: "November 2025",
			cells: ["₹0.00", "₹0.00"],
		});
		expect(rows.slice(-2)).toEqual([
			{
				key: "2026-09",
				head: "September 2026",
				cells: ["₹97,000.00", "₹28,049.00"],
			},
			{
				key: "2026-10",
				head: "October 2026",
				cells: ["₹85,000.00", "₹31,168.00"],
			},
		]);
	});

	test("shows a negative amount with its minus", () => {
		const answer = dashboardAnswer();
		const view = incomeExpensesView(
			{
				...answer,
				incomeExpenses: answer.incomeExpenses.map((entry) =>
					entry.month === "2026-10" ?
						{ ...entry, outMinor: -150000 }
					:	entry,
				),
			},
			IN,
		);
		expect(view.rows.at(-1)?.cells).toEqual(["₹85,000.00", "−₹1,500.00"]);
	});
});

describe("what a press on a bar opens (BR-F08-12, AC-F08-33)", () => {
	const { opens } = incomeExpensesView(dashboardAnswer(), IN);

	test.each([
		[
			"the Income bar of October opens October's income Transactions",
			0,
			11,
			"/transactions?from=2026-10-01&to=2026-10-31&type=income",
		],
		[
			"the Spending bar of September opens September's expenses and refunds",
			1,
			10,
			"/transactions?from=2026-09-01&to=2026-09-30&type=expense,refund",
		],
		[
			"a month with nothing is still a link, to an empty list",
			0,
			0,
			"/transactions?from=2025-11-01&to=2025-11-30&type=income",
		],
	])("%s", (_name, seriesIndex, dataIndex, href) => {
		expect(opens({ seriesIndex, dataIndex })).toBe(href);
	});

	test("a mark that is no month opens nothing", () => {
		expect(opens({ seriesIndex: 0, dataIndex: 12 })).toBeNull();
		expect(opens({ seriesIndex: 1, dataIndex: -1 })).toBeNull();
	});

	test("a month's link is the same one the chart's press builds", () => {
		expect(monthHref("2026-02", "INR", true)).toBe(
			"/transactions?from=2026-02-01&to=2026-02-28&type=income",
		);
		expect(monthHref("2026-02", "INR", false)).toBe(
			"/transactions?from=2026-02-01&to=2026-02-28&type=expense,refund",
		);
	});
});

describe("other formats", () => {
	test("month names and amounts follow the profile's locale and currency", () => {
		const view = incomeExpensesView(dashboardAnswer(), {
			currency: "JPY",
			numberLocale: "ja-JP",
			dateLocale: "ja-JP",
		});
		expect(view.rows.at(-1)?.head).toBe("2026年10月");
		expect(view.rows.at(-1)?.cells[0]).toBe("￥8,500,000");
	});
});

describe("how the chart is drawn", () => {
	const option = incomeExpensesView(dashboardAnswer(), IN).option;

	test("close to its edges, over the months, with no value axis", () => {
		expect(option).toMatchObject({
			grid: { left: 4, right: 4, top: 8, bottom: 24 },
			xAxis: [
				{ type: "category", axisLabel: { show: false } },
				{
					type: "category",
					position: "bottom",
					axisLine: { show: false },
					axisLabel: { interval: 0 },
				},
			],
			yAxis: { type: "value", show: false, splitLine: { show: false } },
		});
	});

	test("the tooltip is for a month, shaded behind both of its bars", () => {
		expect(option).toMatchObject({
			tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
		});
	});

	test("both bars stand on zero, rounded on top, and can be pressed", () => {
		const bar = {
			xAxisIndex: 0,
			itemStyle: { borderRadius: [3, 3, 0, 0] },
			cursor: "pointer",
		};
		expect(option).toMatchObject({ series: [bar, bar] });
	});
});
