import { expect, test } from "vitest";

import { monthFigure } from "../month-figure";

const read = (data: number | undefined, isError: boolean, fetchStatus: string) =>
	monthFigure({ data, isError, fetchStatus }, (figure) => figure * 2);

test.each([
	["what was read, by what is picked of it", 5, false, "idle", 10],
	["a figure of 0 is known", 0, false, "idle", 0],
	["what was read before, when reading it again failed", 5, true, "idle", 10],
	["what was read before, offline", 5, false, "paused", 10],
	["nothing yet", undefined, false, "fetching", "loading"],
	["a read that failed", undefined, true, "idle", null],
	["offline with nothing read", undefined, false, "paused", null],
] as const)("%s", (_name, data, isError, fetchStatus, expected) => {
	expect(read(data, isError, fetchStatus)).toBe(expected);
});
