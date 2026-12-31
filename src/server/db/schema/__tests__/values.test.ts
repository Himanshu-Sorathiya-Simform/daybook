// @vitest-environment node
import { getTableColumns, is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, test } from "vitest";
import * as schema from "..";

/** Every column as `[table.column, SQL type, type in code]`. */
const columns = Object.values(schema as Record<string, unknown>).flatMap((value) => {
	if (!is(value, PgTable)) return [];
	const { name } = getTableConfig(value);
	return Object.values(getTableColumns(value)).map(
		(column) =>
			[
				`${name}.${column.name}`,
				column.getSQLType(),
				column.dataType,
			] as const,
	);
});
const typesOf = (sql: RegExp) =>
	columns
		.filter(([, type]) => sql.test(type))
		.map(([name, , type]) => [name, type]);
const all = (sql: RegExp, type: string) =>
	typesOf(sql).map(([name]) => [name, type]);

// The snapshot test compares what the database holds; this is what the code gets from it.
describe("what a column reads as", () => {
	test("a day is text, never a Date in the server's own zone (TIME-10)", () => {
		expect(typesOf(/^date$/).length).toBeGreaterThan(10);
		expect(typesOf(/^date$/)).toEqual(all(/^date$/, "string"));
	});

	test("an amount in the smallest unit is a number (MON-1)", () => {
		expect(typesOf(/^bigint/).length).toBeGreaterThan(3);
		expect(typesOf(/^bigint/)).toEqual(all(/^bigint/, "number"));
	});
});
