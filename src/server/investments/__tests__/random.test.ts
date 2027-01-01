// @vitest-environment node
import { describe, expect, test } from "vitest";

import { seededRandom, type Words, xoshiro128 } from "../random";

const take = (random: () => number, count: number) =>
	Array.from({ length: count }, random);

describe("xoshiro128** (BR-F07-01)", () => {
	// AC-F07-02
	test("gives the reference numbers for the words 1, 2, 3, 4", () => {
		expect(take(xoshiro128([1, 2, 3, 4]), 4)).toEqual([
			11520, 0, 5927040, 70819200,
		]);
	});

	test("four zero words count as 1, 0, 0, 0, so it never sticks at zero", () => {
		const numbers = take(xoshiro128([0, 0, 0, 0]), 20);
		expect(numbers).toEqual(take(xoshiro128([1, 0, 0, 0]), 20));
		expect(numbers.some((number) => number !== 0)).toBe(true);
	});

	test.each<[string, Words]>([
		["first", [7, 0, 0, 0]],
		["second", [0, 7, 0, 0]],
		["third", [0, 0, 7, 0]],
		["last", [0, 0, 0, 7]],
	])("only the %s word above zero is kept as it is", (_label, words) => {
		expect(take(xoshiro128(words), 20)).not.toEqual(
			take(xoshiro128([1, 0, 0, 0]), 20),
		);
	});

	test("every number is whole, from 0 to 2^32 − 1, with words above 2^31 too", () => {
		const numbers = take(
			xoshiro128([0xffffffff, 0x80000000, 0xdeadbeef, 0xfffffffe]),
			5_000,
		);
		for (const number of numbers)
			expect(Number.isInteger(number) && number >= 0 && number < 2 ** 32).toBe(
				true,
			);
		expect(Math.max(...numbers)).toBeGreaterThan(2 ** 31);
	});

	test("two generators don't share their state, and the words given stay as they were", () => {
		const words: Words = [1, 2, 3, 4];
		const first = xoshiro128(words);
		take(first, 10);
		expect(take(xoshiro128(words), 4)).toEqual([11520, 0, 5927040, 70819200]);
		expect(words).toEqual([1, 2, 3, 4]);
	});
});

describe("a seeded generator", () => {
	test("starts from SHA-256's first 16 bytes, as four little-endian words", () => {
		// SHA-256("abc") begins ba7816bf 8f01cfea 414140de 5dae2223 (FIPS 180-4).
		expect(take(seededRandom("abc"), 8)).toEqual(
			take(xoshiro128([0xbf1678ba, 0xeacf018f, 0xde404141, 0x2322ae5d]), 8),
		);
	});

	test("gives the same numbers for the same seed and others for another", () => {
		const numbers = take(seededRandom("price:nwt:2020-01-02"), 6);
		expect(take(seededRandom("price:nwt:2020-01-02"), 6)).toEqual(numbers);
		expect(take(seededRandom("price:nwt:2020-01-03"), 6)).not.toEqual(numbers);
	});
});
