import { renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test } from "vitest";

import { useDocked } from "../useDocked";
import { arrowsFor } from "../useRowArrows";
import { media } from "./helpers";

afterEach(() => {
	// @ts-expect-error jsdom has none; some tests set one.
	delete window.matchMedia;
});

test.each([
	[true, true],
	[false, false],
])("docked from 1180 px: %s", (docked, expected) => {
	media({ wide: true, docked });
	expect(renderHook(() => useDocked()).result.current).toBe(expected);
});

test("the server draws the docked panel, which CSS hides when it is wrong", () => {
	const Probe = () => String(useDocked());
	expect(renderToString(<Probe />)).toBe("true");
});

test.each([
	[true, true, "off"],
	[true, false, "off"],
	[false, true, "select"],
	[false, false, "focus"],
] as const)("arrows with covered=%s, docked=%s: %s", (covered, docked, mode) => {
	expect(arrowsFor(covered, docked)).toBe(mode);
});
