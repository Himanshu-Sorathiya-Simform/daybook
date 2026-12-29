import { describe, expect, test } from "vitest";

import { OPEN_PARAM, readOpenParam, withoutOpen } from "../open-param";

const ID = "0192f0c4-7a1e-7c3b-9d2a-000000000001";

describe("readOpenParam (BR-F05-21)", () => {
	test("is the id in ?open=", () => {
		expect(OPEN_PARAM).toBe("open");
		expect(readOpenParam(new URLSearchParams(`open=${ID}`))).toBe(ID);
	});

	test("is null with no parameter", () => {
		expect(readOpenParam(new URLSearchParams(""))).toBeNull();
		expect(readOpenParam(new URLSearchParams("view=table"))).toBeNull();
	});

	test("is null for an empty value", () => {
		expect(readOpenParam(new URLSearchParams("open="))).toBeNull();
	});

	test("takes the first of a repeated parameter", () => {
		expect(readOpenParam(new URLSearchParams("open=a&open=b"))).toBe("a");
	});

	test("keeps an id as given, with no trimming or case change", () => {
		expect(readOpenParam(new URLSearchParams("open=%20Ab"))).toBe(" Ab");
	});
});

describe("withoutOpen (BR-F05-21)", () => {
	const origin = "http://localhost:3000";

	test("removes the parameter and leaves the bare page", () => {
		expect(withoutOpen(`${origin}/subscriptions?open=abc`, origin)).toBe(
			"/subscriptions",
		);
	});

	test("keeps every other parameter and the hash", () => {
		expect(
			withoutOpen(`${origin}/subscriptions?x=1&open=abc&y=2#top`, origin),
		).toBe("/subscriptions?x=1&y=2#top");
	});

	test("changes nothing when there is none", () => {
		expect(withoutOpen(`${origin}/subscriptions?x=1`, origin)).toBe(
			"/subscriptions?x=1",
		);
	});

	test("removes a repeated parameter entirely", () => {
		expect(withoutOpen(`${origin}/subscriptions?open=a&open=b`, origin)).toBe(
			"/subscriptions",
		);
	});

	test("leaves a parameter that only ends in the name", () => {
		expect(withoutOpen(`${origin}/goals?reopen=1&open=a`, origin)).toBe(
			"/goals?reopen=1",
		);
	});

	test("takes a relative address too", () => {
		expect(withoutOpen("/subscriptions?open=abc", origin)).toBe(
			"/subscriptions",
		);
	});
});
