import { describe, expect, test } from "vitest";

import { boundsOf, thumbsOf } from "../amount-stops";

/** Check B's edges (F03 section 5), in minor units. */
const EDGES = [
	31500, 40000, 50000, 63000, 80000, 100000, 125000, 160000, 200000, 250000,
	315000,
];
const LAST = EDGES.length - 1;

describe("boundsOf (BR-F03-39)", () => {
	test.each<[string, [number, number], object]>([
		["thumbs at both ends write no bounds", [0, LAST], {}],
		["the lower thumb writes its edge as min", [1, LAST], { minMinor: 40000 }],
		[
			"the upper thumb writes 1 minor unit below its edge as max",
			[0, 4],
			{ maxMinor: 79999 },
		],
		[
			"both thumbs inside write both bounds",
			[4, 9],
			{ minMinor: 80000, maxMinor: 249999 },
		],
		[
			"the upper thumb one edge below the last writes that edge minus 1",
			[0, LAST - 1],
			{ maxMinor: 249999 },
		],
	])("%s", (_name, thumbs, expected) => {
		expect(boundsOf(EDGES, thumbs)).toEqual(expected);
	});
});

describe("thumbsOf (BR-F03-39)", () => {
	test.each<[string, { minMinor?: number; maxMinor?: number }, number[]]>([
		["no bounds put the thumbs at both ends", {}, [0, LAST]],
		[
			"a max below the min still leaves the thumbs one edge apart",
			{ minMinor: 63000, maxMinor: 50000 },
			[3, 4],
		],
		[
			"a min on an edge puts the lower thumb on it",
			{ minMinor: 80000 },
			[4, LAST],
		],
		[
			"a max 1 below an edge puts the upper thumb on that edge",
			{ maxMinor: 79999 },
			[0, 4],
		],
		[
			"a typed min between edges takes the edge below it",
			{ minMinor: 70000 },
			[3, LAST],
		],
		[
			"a typed max between edges takes the edge above it",
			{ maxMinor: 70000 },
			[0, 4],
		],
		[
			"a max exactly on an edge takes the next edge, since max is inclusive",
			{ maxMinor: 80000 },
			[0, 5],
		],
		[
			"a min below every amount keeps the lower thumb at the start",
			{ minMinor: 100 },
			[0, LAST],
		],
		[
			"a min above every amount stops the lower thumb one edge before the end",
			{ minMinor: 9_000_000 },
			[LAST - 1, LAST],
		],
		[
			"a max above every amount keeps the upper thumb at the end",
			{ maxMinor: 9_000_000 },
			[0, LAST],
		],
		[
			"a max below every amount puts the upper thumb on the second edge",
			{ maxMinor: 100 },
			[0, 1],
		],
		[
			"bounds inside one bucket keep the thumbs one edge apart",
			{ minMinor: 64000, maxMinor: 65000 },
			[3, 4],
		],
		[
			"a min above the max still keeps the thumbs one edge apart",
			{ minMinor: 200000, maxMinor: 50000 },
			[8, 9],
		],
	])("%s", (_name, bounds, expected) => {
		expect(thumbsOf(EDGES, bounds)).toEqual(expected);
	});

	test("every quick range of check B maps back to its own edges", () => {
		for (const thumbs of [
			[0, 1],
			[1, 4],
			[4, 9],
			[9, LAST],
		] as const) {
			expect(thumbsOf(EDGES, boundsOf(EDGES, thumbs))).toEqual(thumbs);
		}
	});

	test("two edges give the two ends", () => {
		expect(
			thumbsOf([63000, 80000], { minMinor: 64900, maxMinor: 64900 }),
		).toEqual([0, 1]);
	});
});
