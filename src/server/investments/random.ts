import "server-only";
import { createHash } from "node:crypto";

/** Gives the next whole number from 0 to 4,294,967,295. */
export type Random = () => number;

export type Words = readonly [number, number, number, number];

const rotateLeft = (word: number, by: number) => (word << by) | (word >>> (32 - by));

/** xoshiro128**, a small generator that gives the same numbers on every machine (BR-F07-01).
 * Four zero words would only ever give zeros, so the first becomes 1. */
export function xoshiro128(words: Words): Random {
	const s = Uint32Array.from(words);
	if (s.every((word) => word === 0)) s[0] = 1;
	return () => {
		const result = Math.imul(rotateLeft(Math.imul(s[1]!, 5), 7), 9) >>> 0;
		const carried = s[1]! << 9;
		s[2]! ^= s[0]!;
		s[3]! ^= s[1]!;
		s[1]! ^= s[2]!;
		s[0]! ^= s[3]!;
		s[2]! ^= carried;
		s[3] = rotateLeft(s[3]!, 11);
		return result;
	};
}

/** The generator that belongs to `seed`: its state is the first 16 bytes of the text's SHA-256,
 * as four little-endian words (BR-F07-01, BR-F07-04). */
export function seededRandom(seed: string): Random {
	const hash = createHash("sha256").update(seed).digest();
	return xoshiro128([
		hash.readUInt32LE(0),
		hash.readUInt32LE(4),
		hash.readUInt32LE(8),
		hash.readUInt32LE(12),
	]);
}
