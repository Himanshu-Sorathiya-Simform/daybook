import { describe, expect, test } from "vitest";

import { pageShape } from "../page-shape";

describe("what the page has to show", () => {
	const some = { items: [1] };

	test("while loading, with no failure, there is nothing to show yet", () => {
		expect(pageShape(undefined, false)).toEqual({
			failed: false,
			isEmpty: false,
			showPanel: false,
		});
	});

	test("a load that failed with nothing saved is a failure, with no panel", () => {
		expect(pageShape(undefined, true)).toEqual({
			failed: true,
			isEmpty: false,
			showPanel: false,
		});
	});

	test("a list with nothing in it is empty, with no panel", () => {
		expect(pageShape({ items: [] }, false)).toEqual({
			failed: false,
			isEmpty: true,
			showPanel: false,
		});
	});

	test("a list with something shows the panel", () => {
		expect(pageShape(some, false)).toEqual({
			failed: false,
			isEmpty: false,
			showPanel: true,
		});
	});

	test("a failed refetch with a list saved is not a failure", () => {
		expect(pageShape(some, true).failed).toBe(false);
		expect(pageShape({ items: [] }, true).failed).toBe(false);
	});
});
