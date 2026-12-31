import { describe, expect, test } from "vitest";

import {
	CHOOSE_GOALS_PATH,
	CHOOSE_PARAM,
	goalHref,
	OPEN_PARAM,
	readLinkParam,
	withoutLinkParam,
} from "../open-param";

const ID = "0192f0c4-7a1e-7c3b-9d2a-000000000001";

describe("goalHref (D-687, D-696)", () => {
	test("is the Goals page with the Goal to select, which the page reads back", () => {
		expect(goalHref(ID)).toBe(`/goals?open=${ID}`);
		const { searchParams } = new URL(
			goalHref("a&b=c d"),
			"https://daybook.test",
		);
		expect(readLinkParam(searchParams, OPEN_PARAM)).toBe("a&b=c d");
	});
});

describe("readLinkParam (BR-F05-21)", () => {
	test("is the id in ?open=", () => {
		expect(OPEN_PARAM).toBe("open");
		expect(readLinkParam(new URLSearchParams(`open=${ID}`), OPEN_PARAM)).toBe(
			ID,
		);
	});

	test("is null with no parameter", () => {
		expect(readLinkParam(new URLSearchParams(""), OPEN_PARAM)).toBeNull();
		expect(
			readLinkParam(new URLSearchParams("view=table"), OPEN_PARAM),
		).toBeNull();
	});

	test("is null for an empty value", () => {
		expect(readLinkParam(new URLSearchParams("open="), OPEN_PARAM)).toBeNull();
	});

	test("takes the first of a repeated parameter", () => {
		expect(readLinkParam(new URLSearchParams("open=a&open=b"), OPEN_PARAM)).toBe(
			"a",
		);
	});

	test("keeps an id as given, with no trimming or case change", () => {
		expect(readLinkParam(new URLSearchParams("open=%20Ab"), OPEN_PARAM)).toBe(
			" Ab",
		);
	});
});

describe("withoutLinkParam (BR-F05-21)", () => {
	const origin = "http://localhost:3000";

	test("removes the parameter and leaves the bare page", () => {
		expect(
			withoutLinkParam(`${origin}/subscriptions?open=abc`, origin, OPEN_PARAM),
		).toBe("/subscriptions");
	});

	test("keeps every other parameter and the hash", () => {
		expect(
			withoutLinkParam(
				`${origin}/subscriptions?x=1&open=abc&y=2#top`,
				origin,
				OPEN_PARAM,
			),
		).toBe("/subscriptions?x=1&y=2#top");
	});

	test("changes nothing when there is none", () => {
		expect(
			withoutLinkParam(`${origin}/subscriptions?x=1`, origin, OPEN_PARAM),
		).toBe("/subscriptions?x=1");
	});

	test("removes a repeated parameter entirely", () => {
		expect(
			withoutLinkParam(
				`${origin}/subscriptions?open=a&open=b`,
				origin,
				OPEN_PARAM,
			),
		).toBe("/subscriptions");
	});

	test("leaves a parameter that only ends in the name", () => {
		expect(
			withoutLinkParam(`${origin}/goals?reopen=1&open=a`, origin, OPEN_PARAM),
		).toBe("/goals?reopen=1");
	});

	test("takes a relative address too", () => {
		expect(withoutLinkParam("/subscriptions?open=abc", origin, OPEN_PARAM)).toBe(
			"/subscriptions",
		);
	});
});

describe("the link to the choice of editable Goals (BR-F06-15, D-703)", () => {
	const origin = "https://daybook.test";

	test("is /goals with choose=1, which the page reads back and removes", () => {
		expect(CHOOSE_GOALS_PATH).toBe("/goals?choose=1");
		const { searchParams } = new URL(CHOOSE_GOALS_PATH, origin);
		expect(readLinkParam(searchParams, CHOOSE_PARAM)).toBe("1");
		expect(withoutLinkParam(CHOOSE_GOALS_PATH, origin, CHOOSE_PARAM)).toBe(
			"/goals",
		);
	});

	test("each parameter is read and removed on its own", () => {
		const both = "/goals?open=a&choose=1#top";
		expect(readLinkParam(new URL(both, origin).searchParams, OPEN_PARAM)).toBe(
			"a",
		);
		expect(withoutLinkParam(both, origin, CHOOSE_PARAM)).toBe(
			"/goals?open=a#top",
		);
		expect(withoutLinkParam(both, origin, OPEN_PARAM)).toBe(
			"/goals?choose=1#top",
		);
	});
});
