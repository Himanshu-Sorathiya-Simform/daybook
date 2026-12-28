import "server-only";
import { sql } from "drizzle-orm";
import type { GoalTakeOutBody } from "@/lib/goals/schemas";
import type { Transaction } from "@/lib/transactions/model";
import { ApiError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { requireEntryDates } from "../transactions/dates";
import { insertTransactions, type NewTransaction } from "../transactions/insert";
import { readRow, ROW_JSON, type RowJson } from "../transactions/row";
import type { Tx } from "../with-user";

/** The parts every request that moves a Goal's money shares (BR-F06-44): the rows it writes, the
 * answer to a retry, and the insert, which is all or nothing. */

/** The rows a take-out from `goalId` writes (BR-F06-25): the withdrawal, then the expense or the
 * other Goal's contribution. They share the amount and the dates, and nothing links them
 * (D-681). */
export function takeOutRows(
	goalId: string,
	{
		withdrawalId,
		amountMinor,
		occurredAt,
		occurredOn,
		createdAt,
		to,
	}: Omit<GoalTakeOutBody, "currency">,
): NewTransaction[] {
	const shared = {
		amountMinor,
		occurredAt,
		occurredOn,
		createdAt,
		category: null,
		goalId: null,
		payee: null,
		description: null,
		note: null,
	};
	const withdrawal: NewTransaction = {
		...shared,
		id: withdrawalId,
		type: "goal_withdrawal",
		goalId,
	};
	switch (to.kind) {
		case "unallocated":
			return [withdrawal];
		case "expense": {
			const { id, payee, category } = to;
			return [withdrawal, { ...shared, id, type: "expense", payee, category }];
		}
		case "goal":
			return [
				withdrawal,
				{
					...shared,
					id: to.id,
					type: "goal_contribution",
					goalId: to.goalId,
				},
			];
	}
}

/** The date checks of a take-out, as F03's for a create (TIME-7). `at` is where the take-out sits
 * in the body, such as `money.`. */
export function requireTakeOutDates(
	ctx: ProfiledContext,
	body: Omit<GoalTakeOutBody, "currency">,
	at = "",
): void {
	const ids: Record<string, string> = { withdrawalId: body.withdrawalId };
	if ("id" in body.to) ids["to.id"] = body.to.id;
	requireEntryDates(ctx, { ...body, ids }, at);
}

/**
 * The rows of an earlier try of this request, or `null` when none is written (BR-F06-44). Every
 * row it names is one of the user's, on the Goal the request names for it: those rows, in the
 * request's order. Only some are, or one is on another Goal: 409 `id_conflict`. Another user's row
 * is hidden here, and stops the insert instead.
 */
export async function writtenBefore(
	tx: Tx,
	rows: readonly NewTransaction[],
): Promise<Transaction[] | null> {
	const ids = sql`${sql.param(rows.map((row) => row.id))}::uuid[]`;
	const { rows: found } = await tx.execute<{ row: RowJson }>(
		sql`SELECT ${ROW_JSON} AS row FROM app.transactions WHERE id = ANY(${ids})`,
	);
	if (found.length === 0) return null;
	const byId = new Map(found.map(({ row }) => [row.id, readRow(row)]));
	return rows.map(({ id, goalId }) => {
		const written = byId.get(id);
		if (written?.goalId !== goalId) throw new ApiError("id_conflict");
		return written;
	});
}

/** Writes every row, or answers 409 `id_conflict` when an id is taken, which rolls the request
 * back. The rows come back in the order given. */
export async function insertAll(
	tx: Tx,
	ctx: ProfiledContext,
	rows: readonly NewTransaction[],
): Promise<Transaction[]> {
	const written = await insertTransactions(tx, ctx, rows);
	const byId = new Map(written.map((row) => [row.id, row]));
	return rows.map(({ id }) => {
		const row = byId.get(id);
		if (!row) throw new ApiError("id_conflict");
		return row;
	});
}
