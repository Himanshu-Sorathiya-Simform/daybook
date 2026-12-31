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

	// F07 section 3: a price goes straight into BigInt arithmetic, never through a number.
	const PRICES = ["asset_prices.base_price", "assets.origin_price"];

	test("an amount in the smallest unit is a number (MON-1)", () => {
		const amounts = typesOf(/^bigint/).filter(
			([name]) => !PRICES.includes(name!),
		);
		expect(amounts.length).toBeGreaterThan(3);
		expect(amounts).toEqual(amounts.map(([name]) => [name, "number"]));
	});

	test("an asset's price in 10⁻⁸ USD is a BigInt", () => {
		expect(
			typesOf(/^bigint/)
				.filter(([name]) => PRICES.includes(name!))
				.sort(),
		).toEqual(PRICES.map((name) => [name, "bigint"]));
	});

	test("a quantity is text, so no digit is lost (MON-9)", () => {
		expect(typesOf(/^numeric/)).toEqual([
			["investment_trades.quantity", "string"],
		]);
	});
});
