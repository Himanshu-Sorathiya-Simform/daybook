import "server-only";
import { sql } from "drizzle-orm";
import type { Transaction } from "@/lib/transactions/model";
import type { ProfiledContext } from "../context";
import type { Tx } from "../with-user";
import { readRow, ROW_JSON, type RowJson } from "./row";

/** What a user's new Transaction holds; the rest is set here. */
export type NewTransaction = Pick<
	Transaction,
	| "id"
	| "type"
	| "amountMinor"
	| "occurredAt"
	| "occurredOn"
	| "createdAt"
	| "category"
	| "goalId"
	| "payee"
	| "description"
	| "note"
>;

/** Inserts Transactions the user made, in one statement: source `manual`, `demo` false and
 * `updatedAt` the request clock (BR-F03-19, D-485). The caller has checked them. A row whose id
 * is already taken, by anyone, is not written and is missing from the answer. */
export async function insertTransactions(
	tx: Tx,
	ctx: ProfiledContext,
	rows: readonly NewTransaction[],
): Promise<Transaction[]> {
	const updatedAt = ctx.now.toISOString();
	const values = rows.map(
		(row) =>
			sql`(${row.id}, ${ctx.user.id}, ${row.createdAt}, ${updatedAt}, ${row.type},
				${row.amountMinor}, ${row.occurredAt}, ${row.occurredOn}, ${row.category},
				${row.goalId}, ${row.payee}, ${row.description}, ${row.note}, 'manual', false, 1)`,
	);
	const { rows: written } = await tx.execute<{ row: RowJson }>(
		sql`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type, amount_minor,
			occurred_at, occurred_on, category, goal_id, payee, description, note, source, demo, version)
		VALUES ${sql.join(values, sql`, `)}
		ON CONFLICT (id) DO NOTHING
		RETURNING ${ROW_JSON} AS row`,
	);
	return written.map(({ row }) => readRow(row));
}
