import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import { loadGolden, type LoadedGolden } from "../../../../../seed/load-golden";
import {
	transactionCreateSchema,
	transactionEditSchema,
} from "@/lib/transactions/schemas";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { createTransaction } from "../../transactions/create";
import { editTransaction } from "../../transactions/edit";
import { getTransaction } from "../../transactions/get";
import { deleteTransaction } from "../../transactions/remove";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	refusalOf,
} from "./helpers";

/** Goal Transactions through `createTransaction`, `editTransaction` and `deleteTransaction`
 * (BR-F03-13, BR-F03-14, AC-F03-10, AC-F03-29), with the runtime role and RLS. Cases roll back
 * unless they need two connections, which use Goals of their own. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
/** Goals of the golden user besides the two golden ones. The user has no more than 3 active, so
 * nothing is locked unless a test lowers the limit. */
let completed: string;
let archived: string;
let completedRow: string;
let archivedRow: string;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-rows"));
	other = await loadGolden(owner, await createUser(owner, "goal-rows-other"));
	users.push(golden.userId, other.userId);
	completed = (
		await addGoal(owner, golden.userId, { name: "Laptop", ...COMPLETED })
	).id;
	archived = (await addGoal(owner, golden.userId, { name: "Bike", ...ARCHIVED }))
		.id;
	completedRow = await addMoney(owner, golden.userId, completed, 3000000);
	archivedRow = await addMoney(owner, golden.userId, archived, 200000);
});

afterAll(() => closeOwner(owner, users));

const vacation = () => golden.goal("vacation");
const fund = () => golden.goal("emergencyFund");

/** A create body for a Goal Transaction, made at the golden clock. */
function body(goalId: string, fields: Record<string, unknown> = {}) {
	return transactionCreateSchema.parse({
		id: uuidV7At(GOLDEN_NOW),
		type: "goal_contribution",
		amountMinor: 100000,
		currency: "INR",
		occurredAt: GOLDEN_NOW,
		occurredOn: "2026-11-02",
		createdAt: GOLDEN_NOW,
		goalId,
		...fields,
	});
}

const withdrawal = (goalId: string, amountMinor: number) =>
	body(goalId, { type: "goal_withdrawal", amountMinor });

type Options = { limit?: number | null };

const create = (
	input: ReturnType<typeof body>,
	{ limit = 3 }: Options = {},
	userId = golden.userId,
) =>
	asUser(userId, (tx) =>
		createTransaction(tx, contextWithLimit(userId, limit), input),
	);

/** Edits `id` and answers the row; `before` runs first in the same transaction. */
const edit = (
	id: string,
	fields: Record<string, unknown>,
	{ limit = 3, before }: Options & { before?: (tx: Tx) => Promise<unknown> } = {},
) =>
	asUser(golden.userId, async (tx) => {
		await before?.(tx);
		return editTransaction(
			tx,
			contextWithLimit(golden.userId, limit),
			id,
			1,
			transactionEditSchema.parse(fields),
		);
	});

/** Deletes `ids` in order in one transaction, and answers what is left of them. */
const remove = (ids: string[], { limit = 3 }: Options = {}) =>
	asUser(golden.userId, async (tx) => {
		const ctx = contextWithLimit(golden.userId, limit);
		for (const id of ids) await deleteTransaction(tx, ctx, id, 1);
		return Promise.all(ids.map((id) => getTransaction(tx, id)));
	});

const missing = {
	code: "parent_missing",
	fields: { goalId: "Choose a Goal." },
	details: {},
};
const floor = (message: string) => ({
	code: "validation_failed",
	fields: { amountMinor: message },
	details: {},
});
const belowZero = (name: string) =>
	floor(
		`This would take ${name} below zero. Change or remove a withdrawal first.`,
	);
const readOnly = (
	message: string,
	goalId: string,
	state: string,
	locked = false,
) => ({
	code: "goal_read_only",
	message,
	fields: {},
	details: { goalId, state, locked },
});

describe("a create", () => {
	test("stores a contribution and answers it with its Goal", async () => {
		const input = body(vacation(), { note: "Bonus" });
		const { result } = await create(input);
		expect(result.created).toBe(true);
		expect(result.row).toMatchObject({
			id: input.id,
			type: "goal_contribution",
			amountMinor: 100000,
			category: null,
			payee: null,
			description: null,
			note: "Bonus",
			source: "manual",
			goalId: vacation(),
			goal: { id: vacation(), name: "Vacation", icon: "plane", color: "teal" },
			subscription: null,
			currency: "INR",
		});
	});

	// AC-F03-10; golden: Vacation holds 5,000.00.
	test("refuses a withdrawal above the progress, naming the most it may take", async () => {
		for (const amount of [500001, 600000]) {
			expect(
				await refusalOf(create(withdrawal(vacation(), amount))),
			).toMatchObject(
				floor("You can take out at most ₹5,000.00 from Vacation."),
			);
		}
	});

	test("takes a withdrawal of exactly the progress, and then no more", async () => {
		const { result } = await create(withdrawal(vacation(), 500000));
		expect(result.created).toBe(true);
		const both = asUser(golden.userId, async (tx) => {
			const ctx = contextWithLimit(golden.userId, 3);
			await createTransaction(tx, ctx, withdrawal(vacation(), 500000));
			await createTransaction(tx, ctx, withdrawal(vacation(), 1));
		});
		expect(await refusalOf(both)).toMatchObject(
			floor("You can take out at most ₹0.00 from Vacation."),
		);
	});

	test("a contribution counts at once for a withdrawal after it", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			const ctx = contextWithLimit(golden.userId, 3);
			await createTransaction(tx, ctx, body(vacation()));
			return createTransaction(tx, ctx, withdrawal(vacation(), 600000));
		});
		expect(result.created).toBe(true);
	});

	test("one Goal's money never covers another's withdrawal", async () => {
		// The Emergency fund holds 10,000.00, Vacation 5,000.00.
		expect((await create(withdrawal(fund(), 1000000))).result.created).toBe(
			true,
		);
		expect((await refusalOf(create(withdrawal(vacation(), 1000000)))).code).toBe(
			"validation_failed",
		);
	});

	test("an unknown Goal, or another user's, is parent_missing", async () => {
		for (const id of [uuidV7At(GOLDEN_NOW), other.goal("vacation")]) {
			expect(await refusalOf(create(body(id)))).toMatchObject(missing);
			expect(await refusalOf(create(withdrawal(id, 1)))).toMatchObject(
				missing,
			);
		}
	});

	test("a completed or archived Goal takes no contribution", async () => {
		expect(await refusalOf(create(body(completed)))).toEqual(
			readOnly(
				"Laptop is completed. Reopen it to add money.",
				completed,
				"completed",
			),
		);
		expect(await refusalOf(create(body(archived)))).toEqual(
			readOnly(
				"Bike is archived. Reopen it to add money.",
				archived,
				"archived",
			),
		);
	});

	test("a completed or archived Goal takes a withdrawal within its progress only", async () => {
		expect((await create(withdrawal(completed, 3000000))).result.created).toBe(
			true,
		);
		expect((await create(withdrawal(archived, 200000))).result.created).toBe(
			true,
		);
		expect(await refusalOf(create(withdrawal(archived, 200001)))).toMatchObject(
			floor("You can take out at most ₹2,000.00 from Bike."),
		);
	});

	// The two golden Goals were created at the same instant, so the lower id stays editable.
	test("a locked Goal takes neither, and the open one still does", async () => {
		for (const input of [body(vacation()), withdrawal(vacation(), 1)]) {
			expect(await refusalOf(create(input, { limit: 1 }))).toEqual(
				readOnly(
					"Vacation is locked. Upgrade, or choose it as your editable Goal.",
					vacation(),
					"active",
					true,
				),
			);
		}
		expect((await create(body(fund()), { limit: 1 })).result.created).toBe(true);
	});

	test("an ended Goal is never locked, so its withdrawal still works", async () => {
		expect(
			(await create(withdrawal(archived, 1), { limit: 1 })).result.created,
		).toBe(true);
	});

	// Section 11: the currency (3) and the dates (4) come before the Goal (5).
	test("the currency and the dates are refused before the Goal", async () => {
		const unknown = uuidV7At(GOLDEN_NOW);
		expect(
			(await refusalOf(create(body(unknown, { currency: "USD" })))).code,
		).toBe("currency_mismatch");
		expect(
			(
				await refusalOf(
					create(
						body(unknown, {
							occurredAt: "2026-10-01T06:30:00.000Z",
							occurredOn: "2026-10-01",
						}),
					),
				)
			).code,
		).toBe("date_out_of_window");
	});

	// API-5: a retry is answered whatever has moved since.
	test("a retry answers its row even when the Goal would refuse it now", async () => {
		const input = withdrawal(vacation(), 500000);
		const { result } = await asUser(golden.userId, async (tx) => {
			const ctx = contextWithLimit(golden.userId, 3);
			await createTransaction(tx, ctx, input);
			return createTransaction(tx, contextWithLimit(golden.userId, 1), input);
		});
		expect(result).toMatchObject({ created: false, row: { id: input.id } });
	});
});

describe("an edit", () => {
	// golden #22: 3,000.00 into Vacation, which holds 5,000.00; #23: 1,000.00 out.
	test("changes the amount and note of a contribution", async () => {
		const { result } = await edit(golden.id(22), {
			amountMinor: 250000,
			currency: "INR",
			note: "Less",
		});
		expect(result).toMatchObject({
			amountMinor: 250000,
			note: "Less",
			version: 2,
			goal: { id: vacation(), name: "Vacation" },
		});
	});

	test("raises a withdrawal to the most the Goal holds without it, and no further", async () => {
		const to = (amountMinor: number) =>
			edit(golden.id(23), { amountMinor, currency: "INR" });
		expect((await to(600000)).result.amountMinor).toBe(600000);
		expect(await refusalOf(to(600001))).toMatchObject(
			floor("You can take out at most ₹6,000.00 from Vacation."),
		);
	});

	test("a contribution cannot shrink below what was taken out", async () => {
		const spent = (tx: Tx) =>
			createTransaction(
				tx,
				contextWithLimit(golden.userId, 3),
				withdrawal(vacation(), 400000),
			);
		const to = (amountMinor: number) =>
			edit(golden.id(22), { amountMinor, currency: "INR" }, { before: spent });
		// 1,000.00 is left, so 3,000.00 may drop to 2,000.00.
		expect((await to(200000)).result.amountMinor).toBe(200000);
		expect(await refusalOf(to(199999))).toMatchObject(belowZero("Vacation"));
	});

	test("turning a contribution into a withdrawal is judged as the withdrawal", async () => {
		// Without #22 Vacation holds 2,000.00.
		expect(
			await refusalOf(edit(golden.id(22), { type: "goal_withdrawal" })),
		).toMatchObject(floor("You can take out at most ₹2,000.00 from Vacation."));
		const { result } = await edit(golden.id(22), {
			type: "goal_withdrawal",
			amountMinor: 200000,
			currency: "INR",
		});
		expect(result).toMatchObject({
			type: "goal_withdrawal",
			amountMinor: 200000,
		});
	});

	test("turning a withdrawal into a contribution always fits", async () => {
		const { result } = await edit(golden.id(23), { type: "goal_contribution" });
		expect(result.type).toBe("goal_contribution");
	});

	test("the Goal types and the others never cross", async () => {
		expect(
			(await refusalOf(edit(golden.id(22), { type: "expense" }))).fields,
		).toHaveProperty("type");
		expect(
			(await refusalOf(edit(golden.id(24), { goalId: vacation() }))).fields,
		).toEqual({ goalId: "Only Goal Transactions have a Goal." });
	});

	test("moves a contribution to another Goal", async () => {
		const { result } = await edit(golden.id(22), { goalId: fund() });
		expect(result.goal).toEqual({
			id: fund(),
			name: "Emergency fund",
			icon: "shield",
			color: "blue",
		});
	});

	test("a move checks the floor of the Goal it leaves", async () => {
		const spent = (tx: Tx) =>
			createTransaction(
				tx,
				contextWithLimit(golden.userId, 3),
				withdrawal(vacation(), 300000),
			);
		expect(
			await refusalOf(
				edit(golden.id(22), { goalId: fund() }, { before: spent }),
			),
		).toMatchObject(belowZero("Vacation"));
	});

	test("a move checks the floor of the Goal it enters", async () => {
		// golden #23 moved to the Emergency fund, which holds 10,000.00.
		const move = (amountMinor: number) =>
			edit(golden.id(23), { goalId: fund(), amountMinor, currency: "INR" });
		expect((await move(1000000)).result.goalId).toBe(fund());
		expect(await refusalOf(move(1000001))).toMatchObject(
			floor("You can take out at most ₹10,000.00 from Emergency fund."),
		);
	});

	test("a move to an unknown Goal, or another user's, is parent_missing", async () => {
		for (const goalId of [uuidV7At(GOLDEN_NOW), other.goal("vacation")]) {
			expect(await refusalOf(edit(golden.id(22), { goalId }))).toMatchObject(
				missing,
			);
		}
	});

	test("a move into an ended Goal is refused, a withdrawal's too", async () => {
		expect(
			await refusalOf(edit(golden.id(22), { goalId: completed })),
		).toMatchObject({
			code: "goal_read_only",
			details: { goalId: completed, state: "completed", locked: false },
		});
		expect(
			await refusalOf(edit(golden.id(23), { goalId: archived })),
		).toMatchObject({
			code: "goal_read_only",
			details: { goalId: archived, state: "archived", locked: false },
		});
	});

	test("a move out of an ended Goal is refused", async () => {
		expect(
			await refusalOf(edit(archivedRow, { goalId: vacation() })),
		).toMatchObject({
			code: "goal_read_only",
			details: { goalId: archived, state: "archived" },
		});
	});

	test("a move out of, into or within a locked Goal is refused", async () => {
		const locked = {
			code: "goal_read_only",
			details: { goalId: vacation(), state: "active", locked: true },
		};
		const attempts: [number, Record<string, unknown>][] = [
			[22, { goalId: fund() }],
			[3, { goalId: vacation() }],
			[22, { note: "x" }],
		];
		for (const [row, fields] of attempts) {
			expect(
				await refusalOf(edit(golden.id(row), fields, { limit: 1 })),
			).toMatchObject(locked);
		}
	});

	test("nothing in an ended Goal's row can change, its note included", async () => {
		expect(await refusalOf(edit(completedRow, { note: "x" }))).toEqual(
			readOnly(
				"Laptop is completed, so its Transactions can't be changed.",
				completed,
				"completed",
			),
		);
		expect(await refusalOf(edit(archivedRow, { note: "x" }))).toEqual(
			readOnly(
				"Bike is archived, so its Transactions can't be changed.",
				archived,
				"archived",
			),
		);
	});

	test("the Goal it already has is no move", async () => {
		const { result } = await edit(golden.id(22), {
			goalId: vacation(),
			note: "Same",
		});
		expect(result).toMatchObject({ goalId: vacation(), note: "Same" });
	});

	test("a stale version gets 409 with the row and its Goal, and changes nothing", async () => {
		const run = asUser(golden.userId, (tx) =>
			editTransaction(
				tx,
				contextWithLimit(golden.userId, 3),
				golden.id(22),
				7,
				transactionEditSchema.parse({ note: "x" }),
			),
		);
		expect(await refusalOf(run)).toMatchObject({
			code: "version_conflict",
			details: {
				current: { version: 1, goal: { id: vacation(), name: "Vacation" } },
			},
		});
	});
});

// AC-F03-29, D-237.
describe("a demo Transaction", () => {
	test("moves between demo Goals only", async () => {
		const user = await createUser(owner, "goal-rows-demo");
		users.push(user);
		await loadGolden(owner, user);
		const from = await addGoal(owner, user, { name: "Demo A", demo: true });
		const to = await addGoal(owner, user, { name: "Demo B", demo: true });
		const row = await addMoney(owner, user, from.id, 5000, { demo: true });
		const own = (
			await owner.query<{ id: string }>(
				"SELECT id FROM app.goals WHERE user_id = $1 AND NOT demo LIMIT 1",
				[user],
			)
		).rows[0]!.id;
		const move = (id: string, goalId: string) =>
			asUser(user, (tx) =>
				editTransaction(
					tx,
					contextWithLimit(user, null),
					id,
					1,
					transactionEditSchema.parse({ goalId }),
				),
			);
		expect(await refusalOf(move(row, own))).toMatchObject({
			code: "validation_failed",
			fields: {
				goalId: "Demo Transactions can only move between demo Goals.",
			},
		});
		expect((await move(row, to.id)).result).toMatchObject({
			goalId: to.id,
			demo: true,
		});
		// The user's own rows may enter a demo Goal: the rule is about demo rows.
		const mine = await addMoney(owner, user, own, 5000);
		expect((await move(mine, to.id)).result.goalId).toBe(to.id);
	});
});

describe("a delete", () => {
	// F03 section 7's example: #9 leaves 2,000.00, and #22 then would leave -1,000.00.
	test("goes while the Goal stays at or above zero, and stops where it would not", async () => {
		expect((await remove([golden.id(9)])).result).toEqual([null]);
		expect(await refusalOf(remove([golden.id(9), golden.id(22)]))).toMatchObject(
			belowZero("Vacation"),
		);
	});

	test("a withdrawal can always go", async () => {
		expect((await remove([golden.id(23)])).result).toEqual([null]);
	});

	test("every row of a Goal can go, withdrawals first", async () => {
		const ids = [23, 22, 9].map((n) => golden.id(n));
		expect((await remove(ids)).result).toEqual([null, null, null]);
	});

	test("an ended or locked Goal keeps its rows", async () => {
		expect((await refusalOf(remove([completedRow]))).message).toBe(
			"Laptop is completed, so its Transactions can't be changed.",
		);
		expect((await refusalOf(remove([archivedRow]))).message).toBe(
			"Bike is archived, so its Transactions can't be changed.",
		);
		expect(await refusalOf(remove([golden.id(23)], { limit: 1 }))).toMatchObject(
			{
				code: "goal_read_only",
				details: { goalId: vacation(), state: "active", locked: true },
			},
		);
	});

	test("a stale version gets 409 and keeps the row", async () => {
		const run = asUser(golden.userId, (tx) =>
			deleteTransaction(
				tx,
				contextWithLimit(golden.userId, 3),
				golden.id(23),
				4,
			),
		);
		expect((await refusalOf(run)).code).toBe("version_conflict");
	});
});

describe("two writers of one Goal", () => {
	/** A user with one Goal holding 5,000.00 in two contributions. */
	async function scene(label: string) {
		const user = await createUser(owner, label);
		users.push(user);
		await loadGolden(owner, user);
		const goal = await addGoal(owner, user, { name: "Shared" });
		const rows = [
			await addMoney(owner, user, goal.id, 300000),
			await addMoney(owner, user, goal.id, 200000),
		];
		const ctx = contextWithLimit(user, null);
		return { user, goal, rows, ctx };
	}
	const balance = async (goalId: string) =>
		(
			await owner.query<{ sum: string }>(
				`SELECT sum(CASE type WHEN 'goal_contribution' THEN amount_minor
				   ELSE -amount_minor END)::text AS sum
				 FROM app.transactions WHERE goal_id = $1`,
				[goalId],
			)
		).rows[0]!.sum;

	// AC-F03-10
	test("two withdrawals at once: exactly one is kept", async () => {
		const { goal, ctx } = await scene("goal-rows-race");
		const settled = await Promise.allSettled(
			[0, 1].map(() =>
				withUser(ctx, "write", (tx) =>
					createTransaction(tx, ctx, withdrawal(goal.id, 300000)),
				),
			),
		);
		expect(settled.map((each) => each.status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);
		const lost = settled.find((each) => each.status === "rejected")!;
		expect(await refusalOf(Promise.reject(lost.reason))).toMatchObject(
			floor("You can take out at most ₹2,000.00 from Shared."),
		);
		expect(await balance(goal.id)).toBe("200000");
	});

	test("two deletes at once never leave the Goal below zero", async () => {
		const { user, goal, rows, ctx } = await scene("goal-rows-deletes");
		await addMoney(owner, user, goal.id, -200000);
		// 3,000.00 is left: either contribution may go, never both.
		const settled = await Promise.allSettled(
			rows.map((id) =>
				withUser(ctx, "write", (tx) => deleteTransaction(tx, ctx, id, 1)),
			),
		);
		expect(settled.filter((each) => each.status === "fulfilled")).toHaveLength(
			1,
		);
		expect(Number(await balance(goal.id))).toBeGreaterThanOrEqual(0);
	});

	test("a contribution that waited on Archive is refused by the new state", async () => {
		const { user, goal, ctx } = await scene("goal-rows-archive");
		const refused = await holdingGoal(
			owner,
			user,
			goal.id,
			(holder) =>
				holder.query(
					"UPDATE app.goals SET state = 'archived', archived_at = $2 WHERE id = $1",
					[goal.id, GOLDEN_NOW],
				),
			() =>
				refusalOf(
					withUser(ctx, "write", (tx) =>
						createTransaction(tx, ctx, body(goal.id)),
					),
				),
		);
		expect(refused.message).toBe("Shared is archived. Reopen it to add money.");
	});

	test("a contribution whose Goal is deleted while it waits is parent_missing", async () => {
		const { user, goal, ctx } = await scene("goal-rows-gone");
		const refused = await holdingGoal(
			owner,
			user,
			goal.id,
			async (holder) => {
				await holder.query(
					"DELETE FROM app.transactions WHERE goal_id = $1",
					[goal.id],
				);
				await holder.query("DELETE FROM app.goals WHERE id = $1", [goal.id]);
			},
			() =>
				refusalOf(
					withUser(ctx, "write", (tx) =>
						createTransaction(tx, ctx, body(goal.id)),
					),
				),
		);
		expect(refused).toMatchObject(missing);
	});

	test("an edit and a delete whose Goal went with its rows answer 404", async () => {
		for (const kind of ["edit", "delete"] as const) {
			const { user, goal, rows, ctx } = await scene(`goal-rows-404-${kind}`);
			const refused = await holdingGoal(
				owner,
				user,
				goal.id,
				async (holder) => {
					await holder.query(
						"DELETE FROM app.transactions WHERE goal_id = $1",
						[goal.id],
					);
					await holder.query("DELETE FROM app.goals WHERE id = $1", [
						goal.id,
					]);
				},
				() =>
					refusalOf(
						withUser<unknown>(ctx, "write", (tx) =>
							kind === "edit" ?
								editTransaction(
									tx,
									ctx,
									rows[0]!,
									1,
									transactionEditSchema.parse({ note: "x" }),
								)
							:	deleteTransaction(tx, ctx, rows[0]!, 1),
						),
					),
			);
			expect(refused.code).toBe("not_found");
		}
	});

	// The Goals to lock come from a read before the lock. A row that has moved since is on a Goal
	// nobody checked, here one that is completed, so the write is refused even at its new version.
	test.each(["edit", "delete"] as const)(
		"an %s of a row that moved to another Goal while it waited is a version conflict",
		async (kind) => {
			const { user, goal, rows, ctx } = await scene(`goal-rows-moved-${kind}`);
			const ended = await addGoal(owner, user, COMPLETED);
			const refused = await holdingGoal(
				owner,
				user,
				goal.id,
				(holder) =>
					holder.query(
						"UPDATE app.transactions SET goal_id = $2, version = 2 WHERE id = $1",
						[rows[0], ended.id],
					),
				() =>
					refusalOf(
						withUser<unknown>(ctx, "write", (tx) =>
							kind === "edit" ?
								editTransaction(
									tx,
									ctx,
									rows[0]!,
									2,
									transactionEditSchema.parse({ note: "x" }),
								)
							:	deleteTransaction(tx, ctx, rows[0]!, 2),
						),
					),
			);
			expect(refused).toMatchObject({
				code: "version_conflict",
				details: { current: { id: rows[0], goalId: ended.id, version: 2 } },
			});
			expect(await balance(ended.id)).toBe("300000");
		},
	);

	// The id is read again under the Goal's lock.
	test("a retry whose first try commits while it waits is answered, not judged", async () => {
		const { user, goal, ctx } = await scene("goal-rows-retry");
		const input = withdrawal(goal.id, 500000);
		const answer = await holdingGoal(
			owner,
			user,
			goal.id,
			(holder) =>
				holder.query(
					`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type,
					   amount_minor, occurred_at, occurred_on, goal_id, source, demo, version)
					 VALUES ($1, $2, $3, $3, 'goal_withdrawal', 500000, $3, '2026-11-02', $4,
					   'manual', false, 1)`,
					[input.id, user, GOLDEN_NOW, goal.id],
				),
			() => withUser(ctx, "write", (tx) => createTransaction(tx, ctx, input)),
		);
		expect(answer).toMatchObject({ created: false, row: { id: input.id } });
		expect(await balance(goal.id)).toBe("0");
	});
});
