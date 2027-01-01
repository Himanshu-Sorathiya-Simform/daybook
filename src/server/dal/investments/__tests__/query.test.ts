// @vitest-environment node
import { describe, expect, test } from "vitest";

import { RANGES } from "@/lib/investments/ranges";
import { ApiError } from "../../../api/errors";
import { readDatesQuery, readSeriesQuery } from "../query";

const dates = (query: string) => readDatesQuery(new URLSearchParams(query));
const series = (query: string) => readSeriesQuery(new URLSearchParams(query));

/** The parameters a refusal names, or what was read when there was none. */
function refused(read: () => unknown): unknown {
	try {
		return { read: read() };
	} catch (error) {
		if (!(error instanceof ApiError)) throw error;
		expect(error.code).toBe("bad_request");
		return error.details?.["params"];
	}
}

describe("the dates (F07 section 11, D-724)", () => {
	test.each(RANGES)("range=%s", (range) => {
		expect(dates(`range=${range}`)).toEqual({ range });
	});

	test("from and to together", () => {
		expect(dates("from=2026-10-01&to=2026-10-31")).toEqual({
			from: "2026-10-01",
			to: "2026-10-31",
		});
	});

	test("a start after the end, a far past and a far future are left to the loader", () => {
		for (const [from, to] of [
			["2026-10-31", "2026-10-01"],
			["1999-01-01", "2099-12-31"],
		])
			expect(dates(`from=${from}&to=${to}`)).toEqual({ from, to });
	});

	test("an empty parameter counts as absent, and an unknown one is ignored", () => {
		expect(dates("range=1y&from=&to=")).toEqual({ range: "1y" });
		expect(dates("range=&from=2026-10-01&to=2026-10-02")).toEqual({
			from: "2026-10-01",
			to: "2026-10-02",
		});
		expect(dates("range=1y&open=nwt&compare=btc")).toEqual({ range: "1y" });
	});

	// AC-F07-13
	test.each([
		["neither form", "", ["range"]],
		["only empty ones", "range=&from=&to=", ["range"]],
		["an unknown range", "range=2y", ["range"]],
		["a range in capitals", "range=1Y", ["range"]],
		["a repeated range", "range=1y&range=1y", ["range"]],
		["both forms", "range=1y&from=2026-10-01&to=2026-10-31", ["range"]],
		["a range with one date", "range=1y&from=2026-10-01", ["range", "to"]],
		[
			"an unknown range with dates",
			"range=2y&from=2026-10-01&to=2026-10-31",
			["range"],
		],
		[
			"a repeated range with dates",
			"range=1y&range=1y&from=2026-10-01&to=2026-10-31",
			["range"],
		],
		["no end", "from=2026-10-01", ["to"]],
		["no start", "to=2026-10-31", ["from"]],
		["a day that doesn't exist", "from=2026-02-29&to=2026-10-31", ["from"]],
		["a time", "from=2026-10-01&to=2026-10-31T00:00", ["to"]],
		["short dates", "from=2026-1-1&to=26-10-31", ["from", "to"]],
		[
			"a repeated date",
			"from=2026-10-01&from=2026-10-02&to=2026-10-31",
			["from"],
		],
		["three wrong at once", "range=1y&from=x&to=y", ["range", "from", "to"]],
	])("%s is refused", (_label, query, params) => {
		expect(refused(() => dates(query))).toEqual(params);
	});
});

describe("the series' query", () => {
	test.each(["lqf", "mix"] as const)("compare=%s", (compare) => {
		expect(series(`range=1y&compare=${compare}`)).toEqual({
			dates: { range: "1y" },
			compare,
		});
	});

	test("compare may be left out or empty", () => {
		for (const query of ["range=1y", "range=1y&compare="])
			expect(series(query)).toEqual({
				dates: { range: "1y" },
				compare: undefined,
			});
	});

	test.each([
		["another asset", "range=1y&compare=nwt", ["compare"]],
		["the fixture", "range=1y&compare=golden-mix", ["compare"]],
		["two of them", "range=1y&compare=lqf&compare=mix", ["compare"]],
		["none of the dates either", "compare=none", ["range", "compare"]],
		["bad dates alone", "from=2026-10-01&compare=lqf", ["to"]],
	])("%s is refused", (_label, query, params) => {
		expect(refused(() => series(query))).toEqual(params);
	});
});
