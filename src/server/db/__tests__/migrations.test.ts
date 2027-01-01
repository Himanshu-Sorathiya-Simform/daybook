// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
	CATEGORY_LABELS,
	EXPENSE_CATEGORIES,
	INCOME_CATEGORIES,
} from "@/lib/categories";
import { CURRENCY_EXPONENTS } from "@/lib/currency";
import { QUANTITY_SCALES } from "@/lib/investments/assets";
import { CATALOG } from "../../investments/catalog";

const MIGRATIONS = "drizzle";

const migrationFiles = readdirSync(MIGRATIONS)
	.filter((name) => name.endsWith(".sql"))
	.sort();
const allSql = migrationFiles
	.map((name) => readFileSync(join(MIGRATIONS, name), "utf8"))
	.join("\n");

/** The value tuples of `INSERT INTO "app"."<table>" (...) VALUES (...), (...);`. */
function insertedRows(table: string): string[][] {
	const statement = new RegExp(
		String.raw`INSERT INTO "app"\."${table}" \([^)]*\) VALUES([\s\S]*?);`,
	).exec(allSql);
	if (!statement) return [];
	return [...statement[1]!.matchAll(/\(([^)]*)\)/g)].map((row) =>
		row[1]!.split(",").map((value) => value.trim().replace(/^'|'$/g, "")),
	);
}

describe("reference rows", () => {
	// MON-2
	test("currencies equal src/lib/currency.ts, code and exponent", () => {
		expect(insertedRows("currencies")).toEqual(
			Object.entries(CURRENCY_EXPONENTS).map(([code, exponent]) => [
				code,
				String(exponent),
			]),
		);
	});

	// CAT-1 to CAT-3
	test("categories equal src/lib/categories.ts: key, kind, label and order", () => {
		const expected = [
			...EXPENSE_CATEGORIES.map((key) => [key, "expense"] as const),
			...INCOME_CATEGORIES.map((key) => [key, "income"] as const),
		].map(([key, kind], index) => [
			key,
			kind,
			CATEGORY_LABELS[key],
			String(index + 1),
		]);
		expect(insertedRows("categories")).toEqual(expected);
	});

	// D-106, D-272
	test("assets equal the catalog: key, symbol, name, type, scale, origin price and order", () => {
		expect(insertedRows("assets")).toEqual(
			CATALOG.map((asset) => [
				asset.key,
				asset.symbol,
				asset.name,
				asset.type,
				String(QUANTITY_SCALES[asset.type]),
				String(asset.originPrice),
				String(asset.position),
			]),
		);
	});
});

describe("the database clock (BR-P2-43)", () => {
	// `performance.now()` is exempt: a monotonic timer for durations (Server-Timing), never a
	// date or an instant. `Date.now()` and SQL's `now()` are still caught.
	const CLOCK =
		/\b((?<!performance\.)now\s*\(|current_date\b|current_timestamp\b|localtimestamp\b|transaction_timestamp\s*\(|statement_timestamp\s*\(|clock_timestamp\s*\(|defaultNow\s*\()/i;

	function sourceFiles(dir: string): string[] {
		return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const path = join(dir, entry.name);
			if (entry.isDirectory())
				return entry.name === "__tests__" ? [] : sourceFiles(path);
			return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
		});
	}

	test("no migration uses the database's own clock", () => {
		const offenders = migrationFiles.filter((name) =>
			CLOCK.test(readFileSync(join(MIGRATIONS, name), "utf8")),
		);
		expect(offenders).toEqual([]);
	});

	test("no server module uses the database's own clock", () => {
		const offenders = sourceFiles("src/server").filter((path) =>
			CLOCK.test(readFileSync(path, "utf8")),
		);
		expect(offenders).toEqual([]);
	});

	test.each([
		"DEFAULT now()",
		"current_date",
		"CURRENT_TIMESTAMP",
		"localtimestamp",
		".defaultNow()",
		"clock_timestamp()",
		"Date.now()",
		"SELECT now ()",
	])("the scan catches %s", (text) => {
		expect(CLOCK.test(text)).toBe(true);
	});

	test.each([
		"nowhere",
		"known()",
		"current_dates_table",
		"acknowledgement",
		"performance.now()",
	])("the scan ignores %s", (text) => {
		expect(CLOCK.test(text)).toBe(false);
	});
});

describe("0008_subscriptions, the hand-written parts", () => {
	const sql = readFileSync(join(MIGRATIONS, "0008_subscriptions.sql"), "utf8");
	const statements = sql.split("--> statement-breakpoint");
	const statement = (text: string) =>
		statements.findIndex((candidate) => candidate.includes(text));

	// BR-P2-06, D-96: a bare SET NULL would also null user_id, which is NOT NULL.
	test("the charge link nulls only subscription_id when its Subscription is deleted", () => {
		const link = statements.find((candidate) =>
			candidate.includes('"transactions_subscription_fk"'),
		);
		expect(link).toContain('ON DELETE SET NULL ("subscription_id")');
		expect(sql).not.toMatch(/ON DELETE set null ON UPDATE/i);
	});

	// D-598: charges written before the migration get their day as due date, or the check
	// below would refuse the table on a database that holds golden or stress charges.
	test("charges written earlier get their due date before the checks that need it", () => {
		const backfill = statement(
			`SET "due_on" = "occurred_on" WHERE "source" = 'subscription'`,
		);
		expect(backfill).toBeGreaterThan(-1);
		expect(backfill).toBeLessThan(
			statement('ADD CONSTRAINT "transactions_charge_link"'),
		);
		expect(backfill).toBeLessThan(
			statement('ADD CONSTRAINT "transactions_due_on_is_occurred_on"'),
		);
		expect(backfill).toBeGreaterThan(statement('ADD COLUMN "due_on"'));
	});

	test.each(["subscriptions", "subscription_skips"])(
		"%s has RLS enabled and forced, the two policies and the two grants",
		(table) => {
			const own = statements.filter((candidate) =>
				candidate.includes(`"app"."${table}"`),
			);
			const text = own.join("\n");
			expect(text).toContain(
				`ALTER TABLE "app"."${table}" ENABLE ROW LEVEL SECURITY`,
			);
			expect(text).toContain(
				`ALTER TABLE "app"."${table}" FORCE ROW LEVEL SECURITY`,
			);
			expect(text).toContain(
				`CREATE POLICY owner_isolation ON "app"."${table}" FOR ALL TO daybook_runtime`,
			);
			expect(text).toContain(
				`CREATE POLICY system_access ON "app"."${table}" FOR ALL TO daybook_system`,
			);
			expect(text).toContain(
				`GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."${table}" TO daybook_runtime`,
			);
			expect(text).toContain(
				`GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."${table}" TO daybook_system`,
			);
			expect(text).not.toMatch(
				/GRANT ALL|TO PUBLIC|BYPASSRLS|SECURITY DEFINER/i,
			);
		},
	);

	test("every statement is split by a breakpoint, so none runs two statements at once", () => {
		for (const candidate of statements) {
			const code = candidate
				.split("\n")
				.filter((line) => !line.trim().startsWith("--"))
				.join("\n");
			expect(
				code.split(";").filter((part) => part.trim() !== ""),
			).toHaveLength(code.trim() === "" ? 0 : 1);
		}
	});
});

describe("0009_dashboard_views, the hand-written parts", () => {
	const sql = readFileSync(join(MIGRATIONS, "0009_dashboard_views.sql"), "utf8");
	const statements = sql.split("--> statement-breakpoint");
	const own = statements
		.filter((candidate) => candidate.includes('"app"."dashboard_views"'))
		.join("\n");

	test("has RLS enabled and forced, the two policies and the two grants", () => {
		const table = "dashboard_views";
		expect(own).toContain(
			`ALTER TABLE "app"."${table}" ENABLE ROW LEVEL SECURITY`,
		);
		expect(own).toContain(
			`ALTER TABLE "app"."${table}" FORCE ROW LEVEL SECURITY`,
		);
		expect(own).toContain(
			`CREATE POLICY owner_isolation ON "app"."${table}" FOR ALL TO daybook_runtime`,
		);
		expect(own).toContain(
			`CREATE POLICY system_access ON "app"."${table}" FOR ALL TO daybook_system`,
		);
		expect(own).toContain(
			`GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."${table}" TO daybook_runtime`,
		);
		expect(own).toContain(
			`GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."${table}" TO daybook_system`,
		);
		expect(sql).not.toMatch(/GRANT ALL|TO PUBLIC|BYPASSRLS|SECURITY DEFINER/i);
	});

	test("every statement is split by a breakpoint, so none runs two statements at once", () => {
		for (const candidate of statements) {
			const code = candidate
				.split("\n")
				.filter((line) => !line.trim().startsWith("--"))
				.join("\n");
			expect(
				code.split(";").filter((part) => part.trim() !== ""),
			).toHaveLength(code.trim() === "" ? 0 : 1);
		}
	});
});

describe("0010_goals, the hand-written parts", () => {
	const sql = readFileSync(join(MIGRATIONS, "0010_goals.sql"), "utf8");
	const statements = sql.split("--> statement-breakpoint");
	const statement = (text: string) =>
		statements.findIndex((candidate) => candidate.includes(text));

	test("has RLS enabled and forced, the two policies and the two grants", () => {
		for (const text of [
			'ALTER TABLE "app"."goals" ENABLE ROW LEVEL SECURITY',
			'ALTER TABLE "app"."goals" FORCE ROW LEVEL SECURITY',
			'CREATE POLICY owner_isolation ON "app"."goals" FOR ALL TO daybook_runtime',
			'CREATE POLICY system_access ON "app"."goals" FOR ALL TO daybook_system',
			'GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."goals" TO daybook_runtime',
			'GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."goals" TO daybook_system',
		])
			expect(statement(text), text).toBeGreaterThan(-1);
		expect(sql).not.toMatch(/GRANT ALL|TO PUBLIC|BYPASSRLS|SECURITY DEFINER/i);
	});

	test("the policies carry the same expressions as the first private table's", () => {
		const policies = (name: string, table: string) =>
			readFileSync(join(MIGRATIONS, name), "utf8")
				.split("--> statement-breakpoint")
				.filter((each) =>
					new RegExp(`CREATE POLICY \\w+ ON "app"."${table}"`).test(each),
				)
				.map((each) =>
					each
						.slice(each.indexOf("CREATE POLICY"))
						.replaceAll(`"${table}"`, "<table>")
						.replace(/\s+/g, " ")
						.trim(),
				);
		const expected = policies("0008_subscriptions.sql", "subscriptions");
		expect(expected).toHaveLength(2);
		expect(policies("0010_goals.sql", "goals")).toEqual(expected);
	});

	// The key's target must exist first, and the columns before the checks that name them.
	test("runs in an order Postgres accepts", () => {
		const key = statement('ADD CONSTRAINT "transactions_goal_fk"');
		const column = statement('ADD COLUMN "goal_id"');
		expect(statement('CREATE TABLE "app"."goals"')).toBeLessThan(key);
		expect(column).toBeGreaterThan(-1);
		expect(column).toBeLessThan(key);
		expect(column).toBeLessThan(
			statement('ADD CONSTRAINT "transactions_type_fields"'),
		);
		expect(statement('DROP CONSTRAINT "transactions_type_values"')).toBeLessThan(
			statement('ADD CONSTRAINT "transactions_type_values"'),
		);
	});

	// BR-F06-20: a silent SET NULL would leave a Goal row without its Goal.
	test("the Goal key has no delete action", () => {
		expect(statements[statement('"transactions_goal_fk"')]).toContain(
			"ON DELETE no action",
		);
	});

	test("every statement is split by a breakpoint, so none runs two statements at once", () => {
		for (const candidate of statements) {
			const code = candidate
				.split("\n")
				.filter((line) => !line.trim().startsWith("--"))
				.join("\n");
			expect(
				code.split(";").filter((part) => part.trim() !== ""),
			).toHaveLength(code.trim() === "" ? 0 : 1);
		}
	});
});

describe("0011_investments, the hand-written parts", () => {
	const sql = readFileSync(join(MIGRATIONS, "0011_investments.sql"), "utf8");
	const statements = sql.split("--> statement-breakpoint");
	const statement = (text: string) =>
		statements.findIndex((candidate) => candidate.includes(text));
	const CRUD = "SELECT, INSERT, UPDATE, DELETE";

	test("the trades have RLS enabled and forced, the two policies and the two grants", () => {
		for (const text of [
			'ALTER TABLE "app"."investment_trades" ENABLE ROW LEVEL SECURITY',
			'ALTER TABLE "app"."investment_trades" FORCE ROW LEVEL SECURITY',
			'CREATE POLICY owner_isolation ON "app"."investment_trades" FOR ALL TO daybook_runtime',
			'CREATE POLICY system_access ON "app"."investment_trades" FOR ALL TO daybook_system',
			`GRANT ${CRUD} ON "app"."investment_trades" TO daybook_runtime`,
			`GRANT ${CRUD} ON "app"."investment_trades" TO daybook_system`,
		])
			expect(statement(text), text).toBeGreaterThan(-1);
		expect(sql).not.toMatch(/GRANT ALL|TO PUBLIC|BYPASSRLS|SECURITY DEFINER/i);
	});

	test("the policies carry the same expressions as the Goals'", () => {
		const policies = (name: string, table: string) =>
			readFileSync(join(MIGRATIONS, name), "utf8")
				.split("--> statement-breakpoint")
				.filter((each) =>
					new RegExp(`CREATE POLICY \\w+ ON "app"."${table}"`).test(each),
				)
				.map((each) =>
					each
						.slice(each.indexOf("CREATE POLICY"))
						.replaceAll(`"${table}"`, "<table>")
						.replace(/\s+/g, " ")
						.trim(),
				);
		const expected = policies("0010_goals.sql", "goals");
		expect(expected).toHaveLength(2);
		expect(policies("0011_investments.sql", "investment_trades")).toEqual(
			expected,
		);
	});

	// SEC-3
	test.each(["assets", "asset_prices"])(
		"%s is read by the runtime role and written by the system role alone",
		(table) => {
			const grants = statements
				.map((each) => /GRANT [^;]*;/.exec(each)?.[0])
				.filter((grant) => grant?.includes(`"app"."${table}"`));
			expect(grants).toEqual([
				`GRANT SELECT ON "app"."${table}" TO daybook_runtime;`,
				`GRANT ${CRUD} ON "app"."${table}" TO daybook_system;`,
			]);
			expect(sql).not.toContain(`"app"."${table}" ENABLE ROW LEVEL SECURITY`);
		},
	);

	// BR-F07-02: about 61,000 rows, which the daily pass and the script generate.
	test("writes the assets and no price", () => {
		expect(statement('INSERT INTO "app"."assets"')).toBeGreaterThan(
			statement('CREATE TABLE "app"."assets"'),
		);
		expect(sql).not.toMatch(/INSERT INTO "app"\."asset_prices"/);
	});

	test("every statement is split by a breakpoint, so none runs two statements at once", () => {
		for (const candidate of statements) {
			const code = candidate
				.split("\n")
				.filter((line) => !line.trim().startsWith("--"))
				.join("\n");
			expect(
				code.split(";").filter((part) => part.trim() !== ""),
			).toHaveLength(code.trim() === "" ? 0 : 1);
		}
	});
});
