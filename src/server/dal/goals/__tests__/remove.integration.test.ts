import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import {
	insertProfile,
	loadGolden,
	type LoadedGolden,
} from "../../../../../seed/load-golden";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { getTransaction } from "../../transactions/get";
import { rollup } from "../../transactions/rollup";
import { addExpense, asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { listGoals } from "../read";
import { deleteGoal } from "../remove";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	refusalOf,
} from "./helpers";

/** `deleteGoal` (BR-F06-19, BR-F06-20, D-692) through the runtime role and RLS. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-remove"));
	other = await loadGolden(owner, await createUser(owner, "goal-remove-other"));
	users.push(golden.userId, other.userId);
});

afterAll(() => closeOwner(owner, users));

async function blankUser(label: string): Promise<string> {
	const id = await createUser(owner, label);
	await insertProfile(owner, id);
	users.push(id);
	return id;
}

const vacation = () => golden.goal("vacation");
const ALL = (count: number) => ({ withTransactions: true, count });

/** Deletes in a transaction that rolls back; `after` reads what is left. */
const remove = <T>(
	userId: string,
	id: string,
	input: unknown,
	after: (tx: Tx) => Promise<T>,
	{ limit = 3, version = 1 }: { limit?: number; version?: number } = {},
) =>
	asUser(userId, async (tx) => ({
		answer: await deleteGoal(
			tx,
			contextWithLimit(userId, limit),
			id,
			version,
			input,
		),
		after: await after(tx),
	})).then(({ result }) => result);
const refused = (id: string, input: unknown, options?: { version?: number }) =>
	refusalOf(remove(golden.userId, id, input, async () => null, options));

// AC-F06-07
describe("golden Vacation, with 3 Transactions", () => {
	const dependents = {
		code: "has_dependents",
		message:
			"Vacation has 3 Transactions. Archive it to keep them, or delete it with its Transactions.",
		fields: {},
		details: { count: 3 },
	};

	test("without the flag, or with another count, is 409 with the real one", async () => {
		for (const input of [{}, { withTransactions: false }, ALL(2), ALL(4)]) {
			expect(await refused(vacation(), input)).toEqual(dependents);
		}
	});

	test("a refusal deletes nothing", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			const ctx = contextWithLimit(golden.userId, 3);
			await refusalOf(deleteGoal(tx, ctx, vacation(), 1, ALL(2)));
			return listGoals(tx, ctx);
		});
		expect(result.items).toHaveLength(2);
		expect(result.items[0]?.transactionCount).toBe(3);
	});

	test("with the right count: the Goal, #9, #22 and #23 are gone, and To Goals follow", async () => {
		const ctx = contextWithLimit(golden.userId, 3);
		const { answer, after } = await remove(
			golden.userId,
			vacation(),
			ALL(3),
			async (tx) => ({
				list: await listGoals(tx, ctx),
				rows: await Promise.all(
					[9, 22, 23, 3, 14].map((n) => getTransaction(tx, golden.id(n))),
				),
				months: (
					await rollup(tx, ctx, [{ filter: {}, by: "month" }] as const)
				)[0],
			}),
		);
		expect(answer).toEqual({ deletedTransactions: 3 });
		expect(after.list.items.map((goal) => goal.name)).toEqual([
			"Emergency fund",
		]);
		expect(after.rows.map((row) => row === null)).toEqual([
			true,
			true,
			true,
			false,
			false,
		]);
		// F06 section 5: September 8,000.00 → 5,000.00, October 7,000.00 → 5,000.00.
		expect(
			Object.fromEntries(after.months.map((m) => [m.key, m.toGoalsMinor])),
		).toEqual({ "2026-09": 500000, "2026-10": 500000, "2026-11": 0 });
		expect(after.list.summary.unallocatedAllTimeMinor).toBe(9436300);
	});
});

describe("any Goal", () => {
	test("with no Transactions goes directly; a count for it is refused", async () => {
		const userId = await blankUser("goal-remove-empty");
		const { id } = await addGoal(owner, userId);
		const ctx = contextWithLimit(userId, 3);
		const { answer, after } = await remove(userId, id, {}, (tx) =>
			listGoals(tx, ctx),
		);
		expect(answer).toEqual({ deletedTransactions: 0 });
		expect(after.items).toEqual([]);
		expect(
			await refusalOf(remove(userId, id, ALL(1), async () => null)),
		).toMatchObject({ code: "has_dependents", details: { count: 0 } });
	});

	test.each([
		["completed", COMPLETED],
		["archived", ARCHIVED],
	])("%s goes with its money", async (_label, fields) => {
		const userId = await blankUser(`goal-remove-${_label}`);
		const { id } = await addGoal(owner, userId, fields);
		await addMoney(owner, userId, id, 500);
		await addMoney(owner, userId, id, 100, { demo: true });
		const { answer } = await remove(userId, id, ALL(2), async () => null);
		expect(answer).toEqual({ deletedTransactions: 2 });
	});

	test("locked goes too, and the lock with it", async () => {
		const ctx = contextWithLimit(golden.userId, 1);
		const { after } = await remove(
			golden.userId,
			vacation(),
			ALL(3),
			(tx) => listGoals(tx, ctx),
			{ limit: 1 },
		);
		expect(after.summary.lockedCount).toBe(0);
	});

	test("leaves other Goals' money and every other Transaction", async () => {
		const userId = await blankUser("goal-remove-rest");
		const [gone, kept] = [
			await addGoal(owner, userId),
			await addGoal(owner, userId),
		];
		await addMoney(owner, userId, gone.id, 500);
		await addMoney(owner, userId, kept.id, 700);
		const { result } = await asUser(userId, async (tx) => {
			const ctx = contextWithLimit(userId, 3);
			const expense = await addExpense(tx, userId, {
				payee: "IndiGo",
				amountMinor: 500,
				occurredOn: "2026-11-01",
			});
			await deleteGoal(tx, ctx, gone.id, 1, ALL(1));
			return {
				list: await listGoals(tx, ctx),
				expense: await getTransaction(tx, expense),
			};
		});
		expect(result.list.items[0]).toMatchObject({
			id: kept.id,
			progressMinor: 700,
		});
		expect(result.expense).not.toBeNull();
	});
});

describe("what is refused", () => {
	test("no such Goal: not a UUID, unknown, or another user's, which stays", async () => {
		for (const id of ["nope", uuidV7At(GOLDEN_NOW), other.goal("vacation")])
			expect((await refused(id, ALL(3))).code).toBe("not_found");
		const { rows } = await owner.query(
			"SELECT count(*)::int AS n FROM app.goals WHERE user_id = $1",
			[other.userId],
		);
		expect(rows).toEqual([{ n: 2 }]);
	});

	test("another version, before the count", async () => {
		expect(await refused(vacation(), {}, { version: 2 })).toMatchObject({
			code: "version_conflict",
			details: { current: { id: vacation(), version: 1, currency: "INR" } },
		});
	});

	test("a flag without a count, and a count without the flag", async () => {
		for (const input of [{ withTransactions: true }, { count: 3 }]) {
			const { code, fields } = await refused(vacation(), input);
			expect(code).toBe("validation_failed");
			expect(Object.keys(fields)).toEqual(["count"]);
		}
	});
});

test("money added while the delete waits is counted, so nothing is lost unseen", async () => {
	const userId = await blankUser("goal-remove-wait");
	const { id } = await addGoal(owner, userId);
	const row = await addMoney(owner, userId, id, 500);
	const ctx = contextWithLimit(userId, 3);
	const answer = await holdingGoal(
		owner,
		userId,
		id,
		(holder) =>
			holder.query(
				`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type,
				   amount_minor, occurred_at, occurred_on, goal_id, source, demo, version)
				 SELECT $1, user_id, created_at, updated_at, type, amount_minor, occurred_at,
				   occurred_on, goal_id, source, demo, version
				 FROM app.transactions WHERE id = $2`,
				[uuidV7At(GOLDEN_NOW), row],
			),
		() =>
			refusalOf(
				withUser(ctx, "write", (tx) => deleteGoal(tx, ctx, id, 1, ALL(1))),
			),
	);
	expect(answer).toMatchObject({
		code: "has_dependents",
		details: { count: 2 },
	});
});
