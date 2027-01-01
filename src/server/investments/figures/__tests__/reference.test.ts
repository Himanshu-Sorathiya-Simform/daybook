// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";

import type { CurrencyCode } from "@/lib/currency";
import { holdingsAt } from "../positions";
import { portfolioSeries } from "../series";
import { portfolioFigures } from "../summary";
import { generated } from "./portfolios";

/** The sample account against the design's own engine, which shares no code with this one: every
 * figure, holding, day and compared value of four ranges in all six currencies. The lists are
 * compared by a digest of their lines. */

type Reference = readonly [
	currency: CurrencyCode,
	from: string,
	to: string,
	figures: readonly (number | null)[],
	holdings: string,
	parts: string,
	inLiquidFund: string,
	inIndexEtf: string,
];

const REFERENCE: readonly Reference[] = [
	[
		"INR",
		"2025-11-03",
		"2026-11-02",
		[
			190442711, 110224334, 72239047, 15923301, 23902631, 217, 173, 162951480,
			27491231, 169, 3450272, 159501208, 173323,
		],
		"91fce5a169f556c5",
		"0a6b526ea20e9f99",
		"dd4fb3020c708d07",
		"d0a499bc0fe5bafe",
	],
	[
		"INR",
		"2024-09-05",
		"2026-11-02",
		[
			190442711,
			0,
			175424509,
			15923301,
			30941503,
			null,
			257,
			162951480,
			27491231,
			169,
			3450272,
			159501208,
			173323,
		],
		"91fce5a169f556c5",
		"aae507d3a1f4ec4d",
		"8057b8aa2fcca55a",
		"2b9cd4b4e0ed2b16",
	],
	[
		"INR",
		"2026-10-01",
		"2026-10-31",
		[
			190761825, 192414405, 0, 0, -1652580, -9, -9, 162951480, 27810345, 171,
			3450272, 159501208, 662438,
		],
		"fde25dc8dca9e383",
		"4c2272cf033bc4fc",
		"4ba31cb4499f78e0",
		"f85330b3784bb5e1",
	],
	[
		"INR",
		"2026-08-01",
		"2026-08-31",
		[
			184448731, 197550258, 2489941, 15923301, 331833, 2, 2, 162951480,
			21497251, 132, 3450272, 159501208, -986506,
		],
		"5af6cb2a4a423fa4",
		"9f8806f8ac26744b",
		"8a9d29226e686985",
		"fd3aa46d8f3372d9",
	],
	[
		"USD",
		"2025-11-03",
		"2026-11-02",
		[
			2294491, 1328003, 870351, 191847, 287984, 217, 173, 1963272, 331219, 169,
			41569, 1921703, 2089,
		],
		"4b6ff8450c1d71c7",
		"d01cfac687940570",
		"a7b3bd7bed0c1bca",
		"3d8dd34d0997a66e",
	],
	[
		"USD",
		"2024-09-05",
		"2026-11-02",
		[
			2294491,
			0,
			2113550,
			191847,
			372788,
			null,
			257,
			1963272,
			331219,
			169,
			41569,
			1921703,
			2089,
		],
		"4b6ff8450c1d71c7",
		"6e0793f270e1d91d",
		"7a2d2b817efb6f5c",
		"6e1bd7bb9389f1a5",
	],
	[
		"USD",
		"2026-10-01",
		"2026-10-31",
		[
			2298335, 2318245, 0, 0, -19910, -9, -9, 1963272, 335063, 171, 41569,
			1921703, 7982,
		],
		"94b478bfc12d181e",
		"d629ff1c01ba90ea",
		"018595cc47398cee",
		"f346742489d45040",
	],
	[
		"USD",
		"2026-08-01",
		"2026-08-31",
		[
			2222274, 2380125, 30000, 191847, 3996, 2, 2, 1963272, 259002, 132, 41569,
			1921703, -11884,
		],
		"10fdd286509dc4da",
		"cfbed7902a2a34d2",
		"1e79db58045d3f64",
		"425abbe8d1725c93",
	],
	[
		"EUR",
		"2025-11-03",
		"2026-11-02",
		[
			2065041, 1195204, 783316, 172663, 259184, 217, 173, 1766944, 298097, 169,
			37413, 1729531, 1879,
		],
		"3ba23ce9e9f1843c",
		"9029b83bb901f9eb",
		"5f53547eddad805e",
		"e63f8bd5a10f0f77",
	],
	[
		"EUR",
		"2024-09-05",
		"2026-11-02",
		[
			2065041,
			0,
			1902194,
			172663,
			335510,
			null,
			257,
			1766944,
			298097,
			169,
			37413,
			1729531,
			1879,
		],
		"3ba23ce9e9f1843c",
		"f58d8ab98e88bc31",
		"d53bea72428eeac6",
		"8eb64b87fd834e91",
	],
	[
		"EUR",
		"2026-10-01",
		"2026-10-31",
		[
			2068503, 2086421, 0, 0, -17918, -9, -9, 1766944, 301559, 171, 37413,
			1729531, 7185,
		],
		"6043e94e130ce153",
		"4938d832815c2eca",
		"619023b006133883",
		"3d448f77bb4f3d64",
	],
	[
		"EUR",
		"2026-08-01",
		"2026-08-31",
		[
			2000046, 2142111, 27000, 172663, 3598, 2, 2, 1766944, 233102, 132, 37413,
			1729531, -10698,
		],
		"decfe9a0b9d53225",
		"3c3bffac9604f409",
		"a1e64aac0db1aa89",
		"9ce1f01716cd2307",
	],
	[
		"GBP",
		"2025-11-03",
		"2026-11-02",
		[
			1835592, 1062404, 696281, 153478, 230385, 217, 173, 1570618, 264974, 169,
			33256, 1537362, 1670,
		],
		"270bd85e0b0e2a74",
		"2ae0f56a7a2a8db8",
		"5c1d2ec80ae56396",
		"01e441b072c6e810",
	],
	[
		"GBP",
		"2024-09-05",
		"2026-11-02",
		[
			1835592,
			0,
			1690840,
			153478,
			298230,
			null,
			257,
			1570618,
			264974,
			169,
			33256,
			1537362,
			1670,
		],
		"270bd85e0b0e2a74",
		"fd533db61c0dc71d",
		"6f075fa16e8ede17",
		"58c80b88fa34e41c",
	],
	[
		"GBP",
		"2026-10-01",
		"2026-10-31",
		[
			1838667, 1854596, 0, 0, -15929, -9, -9, 1570618, 268049, 171, 33256,
			1537362, 6384,
		],
		"3008f83f21d39ef2",
		"46cb7fd18fdea253",
		"de4a3a325d993220",
		"eb910dd8240955e9",
	],
	[
		"GBP",
		"2026-08-01",
		"2026-08-31",
		[
			1777818, 1904100, 24000, 153478, 3196, 2, 2, 1570618, 207200, 132, 33256,
			1537362, -9509,
		],
		"c7ebeff81d526032",
		"862462b3a86cb1ad",
		"eb02eb0280261407",
		"7ac78383b10f69a9",
	],
	[
		"JPY",
		"2025-11-03",
		"2026-11-02",
		[
			3441735, 1992006, 1305523, 287771, 431977, 217, 173, 2944907, 496828,
			169, 62355, 2882552, 3132,
		],
		"b3543c96a3786c1e",
		"75be2c5ab0cc553b",
		"8b9621cf9b1fc84f",
		"d435e25317e9331a",
	],
	[
		"JPY",
		"2024-09-05",
		"2026-11-02",
		[
			3441735,
			0,
			3170323,
			287771,
			559183,
			null,
			257,
			2944907,
			496828,
			169,
			62355,
			2882552,
			3132,
		],
		"b3543c96a3786c1e",
		"792e178dcf33608a",
		"cd343acd29d5e3ea",
		"84794293b96f42ea",
	],
	[
		"JPY",
		"2026-10-01",
		"2026-10-31",
		[
			3447502, 3477368, 0, 0, -29866, -9, -9, 2944907, 502595, 171, 62355,
			2882552, 11970,
		],
		"5e3b6985e66414bc",
		"db13e3cd8e95859b",
		"92f61a5283fca814",
		"68ec5647ec73f9a1",
	],
	[
		"JPY",
		"2026-08-01",
		"2026-08-31",
		[
			3333411, 3570185, 44999, 287771, 5998, 2, 2, 2944907, 388504, 132, 62355,
			2882552, -17829,
		],
		"1148fa911c3c9c39",
		"b10c12a2c5fc11eb",
		"97f88c5b71ad4cd6",
		"e099c4e16849e05c",
	],
	[
		"KWD",
		"2025-11-03",
		"2026-11-02",
		[
			6883473, 3984012, 2611050, 575541, 863952, 217, 173, 5889813, 993660,
			169, 124708, 5765105, 6266,
		],
		"7f0a75f45c410386",
		"ed553f5e95b9704e",
		"5f83f260a886a955",
		"f8dad21189d67729",
	],
	[
		"KWD",
		"2024-09-05",
		"2026-11-02",
		[
			6883473,
			0,
			6340646,
			575541,
			1118368,
			null,
			257,
			5889813,
			993660,
			169,
			124708,
			5765105,
			6266,
		],
		"7f0a75f45c410386",
		"413e9e02f086c893",
		"64e13310ec7d9f37",
		"809657cc3d022486",
	],
	[
		"KWD",
		"2026-10-01",
		"2026-10-31",
		[
			6895007, 6954737, 0, 0, -59730, -9, -9, 5889813, 1005194, 171, 124708,
			5765105, 23946,
		],
		"5f791de2b9821761",
		"486c058d3f03c46e",
		"601149f17c5cf67b",
		"87472a028106987d",
	],
	[
		"KWD",
		"2026-08-01",
		"2026-08-31",
		[
			6666822, 7140372, 89998, 575541, 11993, 2, 2, 5889813, 777009, 132,
			124708, 5765105, -35656,
		],
		"c93557c2e9ba712e",
		"02ff26f303a19363",
		"7dfb14c3ea230ce4",
		"528ab50f924f265a",
	],
];

const digest = (lines: (string | number | undefined)[]) =>
	createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16);

describe.each(REFERENCE)(
	"%s, from %s to %s",
	(currency, from, to, numbers, holdings, parts, inLiquidFund, inIndexEtf) => {
		const data = generated("golden@daybook.test", currency, { today: to });
		const range = { from, to };

		test("the summary", () => {
			const figures = portfolioFigures(data, range);
			expect([
				figures.valueMinor,
				figures.startValueMinor,
				figures.boughtMinor,
				figures.soldMinor,
				figures.changeMinor,
				figures.changeTenths,
				figures.twrTenths,
				figures.costMinor,
				figures.gainMinor,
				figures.gainTenths,
				figures.realizedMinor,
				figures.investedMinor,
				figures.dayChangeMinor,
			]).toEqual(numbers);
			expect(
				digest([
					...figures.contributions.map(
						(each) => `${each.assetKey} ${each.changeMinor}`,
					),
					...figures.allocation.map(
						(each) =>
							`${each.type} ${each.valueMinor} ${each.shareTenths}`,
					),
				]),
			).toBe(parts);
		});

		test("the holdings", () => {
			expect(
				digest(
					holdingsAt(data, to).map((each) =>
						[
							each.assetKey,
							each.quantity,
							each.priceMinor,
							each.avgCostMinor,
							each.costMinor,
							each.valueMinor,
							each.gainMinor,
							each.gainTenths,
							each.realizedMinor,
							each.shareTenths,
						].join(" "),
					),
				),
			).toBe(holdings);
		});

		test("every day, with the same money in the Liquid Fund and the Mock Index ETF", () => {
			expect(
				digest(
					portfolioSeries(data, range, "lqf").points.map((point) =>
						[
							point.date,
							point.valueMinor,
							point.investedMinor,
							point.compareMinor,
						].join(" "),
					),
				),
			).toBe(inLiquidFund);
			expect(
				digest(
					portfolioSeries(data, range, "mix").points.map(
						(point) => point.compareMinor,
					),
				),
			).toBe(inIndexEtf);
		});
	},
);
