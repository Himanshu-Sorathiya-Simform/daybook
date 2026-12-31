// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { generateDrizzleJson } from "drizzle-kit/api";
import { expect, test } from "vitest";
import * as schema from "..";

const META = "drizzle/meta";

/** What Drizzle Kit wrote with the latest migration: the tables it creates. */
function latestSnapshot(): { tables: unknown } {
	const name = readdirSync(META)
		.filter((each) => each.endsWith("_snapshot.json"))
		.sort()
		.at(-1)!;
	return JSON.parse(readFileSync(join(META, name), "utf8")) as { tables: unknown };
}

// BR-P2-36: the schema in code and the migrations say the same, so a change to a column, a key,
// an index or a check never stays in the code alone. `pnpm db:generate` writes the missing one.
test("every table, column, key, index and check in the schema is in a migration", () => {
	const inCode = JSON.parse(
		JSON.stringify(
			generateDrizzleJson({ ...schema }, undefined, ["auth", "app"]),
		),
	) as { tables: unknown };
	expect(inCode.tables).toEqual(latestSnapshot().tables);
});
