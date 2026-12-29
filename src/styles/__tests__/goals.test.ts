import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { GOAL_COLORS } from "@/lib/goals/model";

type Rgb = [number, number, number];

/** The variables of `selector`'s flat block in a file of `src/styles`. */
function values(file: string, selector: string): Record<string, string> {
	const css = readFileSync(join(import.meta.dirname, "..", file), "utf8").replace(
		/\/\*[\s\S]*?\*\//g,
		"",
	);
	const found: Record<string, string> = {};
	for (const [, name = "", body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		if (name.trim().split(/\s+/).pop() !== selector) continue;
		for (const [, key = "", hex = ""] of body.matchAll(
			/(--[\w-]+)\s*:\s*(#[0-9a-f]{6})\b/gi,
		))
			found[key] = hex;
	}
	return found;
}

/** A hex color in linear light. */
const linear = (hex: string) =>
	[1, 3, 5].map((at) => {
		const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	}) as Rgb;

/** WCAG's contrast ratio. */
function contrast(a: Rgb, b: Rgb): number {
	const light = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const [low, high] = [light(a), light(b)].sort((x, y) => x - y) as [
		number,
		number,
	];
	return (high + 0.05) / (low + 0.05);
}

const oklab = ([r, g, b]: Rgb): Rgb => {
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
};
const fromOklab = ([L, a, b]: Rgb): Rgb => {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
};

/** `color-mix(in oklab, color 15%, page)`: the tint under a Goal's icon. */
const tint = (color: Rgb, page: Rgb): Rgb => {
	const [a, b] = [oklab(color), oklab(page)];
	return fromOklab(a.map((v, i) => v * 0.15 + (b[i] as number) * 0.85) as Rgb);
};

test("the file holds the 8 fixed colors and no others (BR-F06-04)", () => {
	const names = GOAL_COLORS.map((color) => `--goal-${color}`).sort();
	expect(Object.keys(values("goals.css", ":root")).sort()).toEqual(names);
	expect(Object.keys(values("goals.css", ".dark")).sort()).toEqual(names);
});

describe.each([":root", ".dark"])("contrast in %s", (selector) => {
	const goals = values("goals.css", selector);
	const surfaces = values("colors.css", selector);

	test.each(GOAL_COLORS)(
		"%s is at least 3.5:1 on every surface it sits on",
		(name) => {
			const color = linear(goals[`--goal-${name}`] as string);
			// The page, a hovered row, a selected row, and the empty part of the bar.
			for (const surface of ["--page", "--soft", "--accent-soft", "--track"])
				expect(
					contrast(color, linear(surfaces[surface] as string)),
					surface,
				).toBeGreaterThanOrEqual(3.5);
			const page = linear(surfaces["--page"] as string);
			expect(
				contrast(color, tint(color, page)),
				"tint",
			).toBeGreaterThanOrEqual(3.5);
		},
	);
});

test("the contrast sums are right, by WCAG's own extremes", () => {
	expect(contrast(linear("#000000"), linear("#ffffff"))).toBeCloseTo(21, 5);
	expect(contrast(linear("#777777"), linear("#ffffff"))).toBeCloseTo(4.48, 2);
});
