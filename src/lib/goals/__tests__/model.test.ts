// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { GOAL_COLORS, GOAL_ICONS, GOAL_STATES } from "../model";

const sql = readFileSync("drizzle/0010_goals.sql", "utf8");

/** The quoted values between `CONSTRAINT "<name>"` and the next constraint. */
function valuesOf(name: string): string[] {
	const start = sql.indexOf(`CONSTRAINT "${name}"`);
	const end = sql.indexOf("CONSTRAINT", start + 12);
	return [...sql.slice(start, end).matchAll(/'([^']*)'/g)].map((m) => m[1]!);
}

// A value the code offers and the table refuses would be a 422 no message explains.
test("the lists are exactly the ones the table checks", () => {
	expect(valuesOf("goals_icon_values")).toEqual([...GOAL_ICONS]);
	expect(valuesOf("goals_color_values")).toEqual([...GOAL_COLORS]);
	expect(valuesOf("goals_state_fields")).toEqual([...GOAL_STATES]);
});

// BR-F06-04, D-262
test("piggy-bank and blue come first, as the defaults, and nothing repeats", () => {
	expect(GOAL_ICONS[0]).toBe("piggy-bank");
	expect(GOAL_COLORS[0]).toBe("blue");
	expect(new Set(GOAL_ICONS).size).toBe(13);
	expect(new Set(GOAL_COLORS).size).toBe(8);
});
