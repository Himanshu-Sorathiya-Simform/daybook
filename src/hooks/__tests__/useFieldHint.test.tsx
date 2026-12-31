import { renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { useFieldHint } from "../useFieldHint";

type Options = Parameters<typeof useFieldHint>[0];

const linked = (options: Options) => {
	const { hintId, hintProps } = renderHook(() => useFieldHint(options)).result
		.current;
	return { hintId, described: hintProps["aria-describedby"] };
};

describe("what a field is described by", () => {
	test("its hint, by the hint's id", () => {
		const { hintId, described } = linked({
			hint: "Was Netflix",
			error: undefined,
		});
		expect(hintId).not.toBe("");
		expect(described).toBe(hintId);
	});

	test("the hint first, then what the caller gave, as two ids", () => {
		const { hintId, described } = linked({
			hint: "Was Netflix",
			error: undefined,
			describedBy: "more",
		});
		expect(described).toBe(`${hintId} more`);
	});

	test("only what the caller gave, with no hint", () => {
		expect(
			linked({ hint: undefined, error: undefined, describedBy: "more" })
				.described,
		).toBe("more");
	});

	test("only what the caller gave, while an error stands in for the hint", () => {
		expect(
			linked({ hint: "Was Netflix", error: "Too long.", describedBy: "more" })
				.described,
		).toBe("more");
	});

	test.each<[string, Options]>([
		["no hint", { hint: undefined, error: undefined }],
		["an empty hint", { hint: "", error: undefined }],
		["a hint an error replaces", { hint: "Was Netflix", error: "Too long." }],
	])("nothing at all, not an empty id, with %s", (_name, options) => {
		const { hintProps } = renderHook(() => useFieldHint(options)).result.current;
		expect(hintProps).toStrictEqual({});
	});
});

test("the hint keeps its id while it comes, changes and goes", () => {
	const { result, rerender } = renderHook(
		(hint: string | undefined) => useFieldHint({ hint, error: undefined }),
		{ initialProps: undefined as string | undefined },
	);
	const { hintId } = result.current;
	rerender("Was Netflix");
	expect(result.current.hintProps["aria-describedby"]).toBe(hintId);
	rerender("Was Hulu");
	expect(result.current.hintProps["aria-describedby"]).toBe(hintId);
	rerender(undefined);
	expect(result.current.hintProps).toStrictEqual({});
	expect(result.current.hintId).toBe(hintId);
});
