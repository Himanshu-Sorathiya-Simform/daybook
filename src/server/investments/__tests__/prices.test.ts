// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import { CATALOG } from "../catalog";
import {
	dailyReturn,
	datesIn,
	type DatedPrice,
	movedPrice,
	nextPrice,
	priceOn,
	pricesAfter,
} from "../prices";

const assetOf = (key: string) => CATALOG.find((asset) => asset.key === key)!;
const nwt = assetOf("nwt");
const big = (value: number | string) => BigInt(value);

/** Each asset's price on 29 February 2024 and 2 November 2026, from the design's own engine,
 * which shares no code with this one: it even hashes by hand. */
const REFERENCE: [key: string, leapDay: string, goldenDay: string][] = [
	["nwt", "22880998357", "44308878143"],
	["ctr", "6309681414", "5039295073"],
	["fbe", "4039902418", "9070804836"],
	["tsa", "7100590872", "4451219206"],
	["lwh", "17878411907", "56176124234"],
	["adw", "12499577144", "15766535520"],
	["mix", "15814134609", "16323177168"],
	["gbe", "10064143191", "14385380314"],
	["gee", "4041949461", "8247459274"],
	["tle", "19239216359", "26492419759"],
	["dve", "5925901276", "9141985154"],
	["eme", "5108514918", "5718791711"],
	["auc", "23808747085185", "12132080428702"],
	["nbt", "693873654960", "385340923478"],
	["lmc", "21595818800", "37338922434"],
	["qtz", "1418671303", "1396870476"],
	["pbl", "1990415631", "4514952969"],
	["zph", "12839769", "12120930"],
	["sgf", "3515069302", "4717118834"],
	["baf", "1941734804", "2156535959"],
	["lqf", "1253993705", "1430899005"],
	["scf", "3775153275", "3125972086"],
	["if5", "5719720309", "8850252587"],
	["tsf", "2543629234", "3176619110"],
];

describe("a day's return (BR-F07-01)", () => {
	// AC-F07-02
	test("Northwind Tech moves +9,840 ppm on 2020-01-02 and +9,641 on the 3rd", () => {
		expect(dailyReturn(nwt, "2020-01-02")).toBe(9_840);
		expect(dailyReturn(nwt, "2020-01-03")).toBe(9_641);
	});

	test("is whole, and never past the drift and three full draws", () => {
		for (const asset of [nwt, assetOf("lqf"), assetOf("zph")])
			for (let day = 1; day <= 28; day++) {
				const move = dailyReturn(
					asset,
					`2026-02-${String(day).padStart(2, "0")}`,
				);
				expect(Number.isInteger(move)).toBe(true);
				expect(Math.abs(move - asset.drift)).toBeLessThanOrEqual(
					3 * asset.volatility,
				);
			}
	});

	test("without volatility it is the drift", () => {
		expect(
			dailyReturn({ key: "calm", drift: 77, volatility: 0 }, "2026-10-01"),
		).toBe(77);
	});

	test("stops at half of the price, up or down", () => {
		const wild = (drift: number) =>
			dailyReturn({ key: "wild", drift, volatility: 0 }, "2026-10-01");
		expect(wild(500_000)).toBe(500_000);
		expect(wild(500_001)).toBe(500_000);
		expect(wild(-500_000)).toBe(-500_000);
		expect(wild(-500_001)).toBe(-500_000);
	});

	test("each asset and each day has draws of its own", () => {
		const moves = [
			dailyReturn(nwt, "2026-10-01"),
			dailyReturn(nwt, "2026-10-02"),
			dailyReturn({ ...nwt, key: "ctr" }, "2026-10-01"),
		];
		expect(new Set(moves).size).toBe(3);
	});
});

describe("a moved price", () => {
	// F07 section 5, one price step
	test("182.00 USD at +12,000 ppm becomes 184.184", () => {
		expect(movedPrice(big("18200000000"), 12_000)).toBe(big("18418400000"));
	});

	test("rounds half away from zero", () => {
		expect(movedPrice(big(500), 1_000)).toBe(big(501));
		expect(movedPrice(big(500), 999)).toBe(big(500));
	});

	// AC-F07-11
	test("at the floor of 100 it can't fall, and +5,000 ppm moves it to 101", () => {
		expect(movedPrice(big(100), -500_000)).toBe(big(100));
		expect(movedPrice(big(100), 0)).toBe(big(100));
		expect(movedPrice(big(100), 4_999)).toBe(big(100));
		expect(movedPrice(big(100), 5_000)).toBe(big(101));
		expect(movedPrice(big(101), -10_000)).toBe(big(100));
		expect(movedPrice(big(102), -10_000)).toBe(big(101));
	});
});

describe("a price from the origin", () => {
	// AC-F07-02
	test("Northwind Tech's first three days", () => {
		expect(priceOn(nwt, "2020-01-01")).toBe(big("18200000000"));
		expect(priceOn(nwt, "2020-01-02")).toBe(big("18379088000"));
		expect(priceOn(nwt, "2020-01-03")).toBe(big("18556280787"));
	});

	test("the reference covers every asset", () => {
		expect(REFERENCE.map(([key]) => key)).toEqual(
			CATALOG.map((asset) => asset.key),
		);
	});

	test.each(REFERENCE)("%s is right years later", (key, leapDay, goldenDay) => {
		// The later day first: an earlier one must still be found in what is already known.
		expect(priceOn(assetOf(key), "2026-11-02")).toBe(big(goldenDay));
		expect(priceOn(assetOf(key), "2024-02-29")).toBe(big(leapDay));
		expect(priceOn(assetOf(key), "2020-01-01")).toBe(assetOf(key).originPrice);
	});

	test("there is none before the origin", () => {
		expect(() => priceOn(nwt, "2019-12-31")).toThrow(
			new RangeError("There are no prices before 2020-01-01."),
		);
	});
});

describe("the prices after the last stored one (BR-F07-02)", () => {
	const stored = (date: string): DatedPrice => ({
		date,
		basePrice: priceOn(nwt, date),
	});

	test("with none stored they start with the origin's own price", () => {
		expect(pricesAfter(nwt, null, "2020-01-03")).toEqual([
			{ date: "2020-01-01", basePrice: big("18200000000") },
			{ date: "2020-01-02", basePrice: big("18379088000") },
			{ date: "2020-01-03", basePrice: big("18556280787") },
		]);
		expect(pricesAfter(nwt, null, "2020-01-01")).toHaveLength(1);
	});

	test("one day later there is one, and after a gap one for each day", () => {
		expect(pricesAfter(nwt, stored("2026-10-31"), "2026-11-01")).toEqual([
			stored("2026-11-01"),
		]);
		expect(pricesAfter(nwt, stored("2026-02-27"), "2026-03-02")).toEqual([
			stored("2026-02-28"),
			stored("2026-03-01"),
			stored("2026-03-02"),
		]);
	});

	test("there are none on the last day itself, or when more is stored than asked", () => {
		expect(pricesAfter(nwt, stored("2026-11-02"), "2026-11-02")).toEqual([]);
		expect(pricesAfter(nwt, stored("2026-11-02"), "2026-10-01")).toEqual([]);
	});

	test("they go on from the stored price, not from one worked out again", () => {
		const basePrice = big(1_000_000);
		const [next, after] = pricesAfter(
			nwt,
			{ date: "2026-10-31", basePrice },
			"2026-11-02",
		);
		expect(next?.basePrice).toBe(nextPrice(nwt, "2026-11-01", basePrice));
		expect(after?.basePrice).toBe(nextPrice(nwt, "2026-11-02", next!.basePrice));
	});

	// AC-F07-02: catch-up stores what the generator works out.
	test.each(CATALOG.map((asset) => [asset.key, asset] as const))(
		"for %s they are the pure function's, day by day",
		(_key, asset) => {
			const prices = pricesAfter(asset, null, "2026-11-02");
			expect(prices).toHaveLength(2_498);
			expect(
				prices.filter(
					(price) => priceOn(asset, price.date) !== price.basePrice,
				),
			).toEqual([]);
			expect(new Set(prices.map((price) => price.date)).size).toBe(2_498);
		},
	);
});

describe("the dates of a range", () => {
	test("run from the first day to the last, across months and leap days", () => {
		expect(datesIn("2028-02-27", "2028-03-02")).toEqual([
			"2028-02-27",
			"2028-02-28",
			"2028-02-29",
			"2028-03-01",
			"2028-03-02",
		]);
		expect(datesIn("2026-12-31", "2027-01-01")).toEqual([
			"2026-12-31",
			"2027-01-01",
		]);
	});

	test("can be one day, the origin's too", () => {
		expect(datesIn("2020-01-01", "2020-01-01")).toEqual(["2020-01-01"]);
		expect(datesIn("2026-11-02", "2026-11-02")).toEqual(["2026-11-02"]);
	});

	test("are none when the range runs backwards, and refused before the origin", () => {
		expect(datesIn("2026-11-02", "2026-11-01")).toEqual([]);
		expect(datesIn("2020-01-05", "2019-12-25")).toEqual([]);
		expect(() => datesIn("2019-12-31", "2020-01-02")).toThrow(
			new RangeError("There are no prices before 2020-01-01."),
		);
	});

	test("are the caller's own: changing them changes no later answer", () => {
		datesIn("2020-01-01", "2020-01-03").length = 0;
		expect(datesIn("2020-01-01", "2020-01-03")).toHaveLength(3);
	});
});

// AC-F07-02
describe("no floating point in server/investments", () => {
	const FLOATS = /Math\.(exp|log|pow|sqrt|random)|toFixed|parseFloat/;
	/** The code of a file, without its comments and text. */
	const codeOf = (file: string) =>
		readFileSync(join("src/server/investments", file), "utf8")
			.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
			.replace(/"[^"\n]*"|`[^`]*`/g, '""');
	const files = readdirSync("src/server/investments", { recursive: true })
		.map(String)
		.filter((name) => name.endsWith(".ts") && !name.includes("__tests__"));

	test.each(files)("%s", (file) => {
		const code = codeOf(file);
		expect(code).not.toMatch(FLOATS);
		// Its two divisions, the rounded one and the cut one, are of BigInts.
		if (file === "money.ts") expect(code.match(/\s\/\s/g)).toHaveLength(2);
		else expect(code).not.toMatch(/\s\/\s/);
	});
});
