// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { ASSET_TYPES } from "@/lib/investments/assets";
import { CATALOG, ORIGIN_DATE } from "../catalog";

const spec = readFileSync("docs/features/F07-investments.md", "utf8");

/** What F07 section 3's catalog table holds for each type: its assets, and its drift and
 * volatility as text. */
function specRow(type: string) {
	const cells = spec
		.split("\n")
		.find((line) => line.startsWith(`| ${type} `) && line.includes("Drift"))!
		.split("|")
		.map((cell) => cell.trim());
	const assets = [
		...cells[2]!.matchAll(/([^,()]+) \(([A-Z0-9]+), ([\d,]+\.\d\d)\)/g),
	].map(([, name, symbol, price]) => ({
		name: name!.trim(),
		symbol,
		originPrice: BigInt(price!.replace(/[,.]/g, "")) * BigInt(10 ** 6),
	}));
	return { assets, moves: cells[3]! };
}

const ofType = (type: string) => CATALOG.filter((asset) => asset.type === type);

test("prices start on 2020-01-01 (BR-F07-01)", () => {
	expect(ORIGIN_DATE).toBe("2020-01-01");
});

// D-106
test("holds 24 assets with their own keys, symbols and names, 6 of each type", () => {
	expect(CATALOG).toHaveLength(24);
	for (const field of ["key", "symbol", "name"] as const)
		expect(new Set(CATALOG.map((asset) => asset[field])).size, field).toBe(24);
	for (const type of ASSET_TYPES) expect(ofType(type), type).toHaveLength(6);
});

test("a key is the symbol in lower case", () => {
	for (const asset of CATALOG) expect(asset.key).toBe(asset.symbol.toLowerCase());
});

describe.each(ASSET_TYPES)("%s (F07 section 3, D-272)", (type) => {
	test("the six assets are the spec's: names, symbols, prices and order", () => {
		const { assets } = specRow(type);
		expect(assets).toHaveLength(6);
		expect(
			ofType(type).map(({ name, symbol, originPrice }) => ({
				name,
				symbol,
				originPrice,
			})),
		).toEqual(assets);
	});

	test("their positions are 1 to 6, in that order", () => {
		expect(ofType(type).map((asset) => asset.position)).toEqual([
			1, 2, 3, 4, 5, 6,
		]);
	});
});

describe("drift and volatility, in parts per million", () => {
	const MOVES = {
		stock: [250, 15_000],
		etf: [200, 9_000],
		crypto: [1_000, 30_000],
		mutual_fund: [220, 7_000],
	} as const;

	test.each(Object.entries(MOVES))("%s", (type, [drift, volatility]) => {
		const { moves } = specRow(type);
		expect(moves).toContain(
			`rift +${drift.toLocaleString("en-US")} ppm, volatility ${volatility.toLocaleString("en-US")} ppm`,
		);
		for (const asset of ofType(type).filter(({ key }) => key !== "lqf"))
			expect([asset.key, asset.drift, asset.volatility]).toEqual([
				asset.key,
				drift,
				volatility,
			]);
	});

	test("the Liquid Fund barely moves", () => {
		expect(specRow("mutual_fund").moves).toContain(
			"LQF: drift +150, volatility 300",
		);
		expect(CATALOG.find((asset) => asset.key === "lqf")).toMatchObject({
			drift: 150,
			volatility: 300,
			position: 3,
		});
	});
});

test("an origin price is in 10⁻⁸ USD: 182.00 USD is 18,200,000,000", () => {
	const price = (key: string) =>
		CATALOG.find((asset) => asset.key === key)?.originPrice;
	expect(price("nwt")).toBe(BigInt("18200000000"));
	expect(price("auc")).toBe(BigInt("4200000000000"));
	expect(price("zph")).toBe(BigInt("8000000"));
});
