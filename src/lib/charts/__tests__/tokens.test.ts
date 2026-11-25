// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { CHART_THEME_NAMES, CHART_TOKENS } from "../tokens";

const css = readFileSync("src/styles/colors.css", "utf8");

/** The value of `--name` in the first block that starts with `selector`. */
function token(selector: string, name: string): string | undefined {
	const start = css.indexOf(`${selector} {`);
	const block = css.slice(start, css.indexOf("}", start));
	return new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(block)?.[1];
}

describe("the chart tokens are the design tokens (BR-F09-15)", () => {
	// A canvas cannot read CSS variables, so they are copied: this keeps the copy honest.
	test.each([
		["light", ":root"],
		["dark", ".dark"],
	] as const)("every %s colour is its token in %s", (theme, selector) => {
		for (const [name, value] of Object.entries(CHART_TOKENS[theme])) {
			const cssName = { ink2: "ink-2", ink3: "ink-3" }[name] ?? name;
			expect(token(selector, cssName), `${theme} ${name}`).toBe(value);
		}
	});

	test("both themes name the same colours", () => {
		expect(Object.keys(CHART_TOKENS.dark)).toEqual(
			Object.keys(CHART_TOKENS.light),
		);
	});

	test("the dark colours are not the light ones", () => {
		for (const name of Object.keys(
			CHART_TOKENS.light,
		) as (keyof typeof CHART_TOKENS.light)[]) {
			expect(CHART_TOKENS.dark[name]).not.toBe(CHART_TOKENS.light[name]);
		}
	});

	test("every colour is a six-digit hex", () => {
		for (const theme of Object.values(CHART_TOKENS)) {
			for (const value of Object.values(theme))
				expect(value).toMatch(/^#[0-9a-f]{6}$/);
		}
	});
});

describe("the theme names (BR-F09-15)", () => {
	test("are daybook-light and daybook-dark", () => {
		expect(CHART_THEME_NAMES).toEqual({
			light: "daybook-light",
			dark: "daybook-dark",
		});
	});
});
