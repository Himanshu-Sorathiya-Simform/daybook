import "server-only";
import type { Transaction } from "@/lib/transactions/model";
import type { TransactionCreateBody } from "@/lib/transactions/schemas";
import { ApiError } from "../../api/errors";
import type { ProfiledContext } from "../context";
import { lockCurrency, type WithCurrency } from "../currency";
import { judgeNewRow, lockForCreate } from "../goals/checks";
import type { Tx } from "../with-user";
import { requireEntryDates } from "./dates";
import { getTransaction } from "./get";
import { insertTransactions } from "./insert";

/**
 * Creates a Transaction with the client's id (BR-F03-20, BR-P2-20), in section 11's check order:
 * the schema has run (steps 1 and 2); then the profile lock (3) and the id lookup, so an id
 * the user already has answers that row unchanged, whatever has moved since (API-5, D-493);
 * then the currency (3), the dates (4) and, for a Goal Transaction, its Goal (5): the lock, the
 * id once more, since a copy of this create may have committed while it waited, then the Goal's
 * state and floor (BR-F03-13, BR-F03-14); then the insert (7). Source is `manual`, `demo` false,
 * `createdAt` the client's and `updatedAt` the request clock (BR-F03-19, D-485). An id that
 * is not the user's answers 409 `id_conflict`. Answers carry the locked currency.
 */
export async function createTransaction(
	tx: Tx,
	ctx: ProfiledContext,
	body: TransactionCreateBody,
): Promise<{ row: WithCurrency<Transaction>; created: boolean }> {
	const currency = await lockCurrency(tx);
	const existing = await getTransaction(tx, body.id);
	if (existing) return { row: { ...existing, currency }, created: false };

	if (currency !== body.currency) throw new ApiError("currency_mismatch");
	requireEntryDates(ctx, { ...body, ids: { id: body.id } });
	if (body.goalId !== null) {
		const goals = await lockForCreate(tx, ctx, body.goalId);
		const written = await getTransaction(tx, body.id);
		if (written) return { row: { ...written, currency }, created: false };
		judgeNewRow(ctx, goals, { ...body, goalId: body.goalId });
	}

	const [inserted] = await insertTransactions(tx, ctx, [body]);
	if (inserted) return { row: { ...inserted, currency }, created: true };

	// The id exists: the user's own row is this create, committed by another request since the
	// lookup (API-5); anyone else's stays hidden by RLS.
	const raced = await getTransaction(tx, body.id);
	if (!raced) throw new ApiError("id_conflict");
	return { row: { ...raced, currency }, created: false };
}
