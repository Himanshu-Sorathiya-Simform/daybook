import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import type { GoalList, GoalWritten } from "@/lib/goals/answers";
import type { Transaction } from "@/lib/transactions/model";
import { call } from "@/server/api/__tests__/call";
import {
	closeOwner,
	connectOwner,
	dataOf,
	errorOf,
	freezeGoldenClock,
	type GoldenSignedIn,
	goldenSignedIn,
	sentTwiceWithOneKey,
	type SignedIn,
} from "@/server/api/__tests__/endpoint";
import { addGoal, addMoney } from "@/server/dal/goals/__tests__/helpers";
import { PATCH as editTransaction } from "../../../transactions/[id]/route";
import {
	changeGoal,
	createGoal,
	freshUser,
	goalBody,
	listGoals,
	newId,
	openingBody,
	shareBody,
	shareOut,
	spentAt,
	stateBody,
	takeOut,
	takeOutBody,
	UNALLOCATED,
	undoWrite,
	WAS_ACTIVE,
} from "../../__tests__/helpers";

/** `POST /api/goals/undo` (F06 section 11, BR-F06-32) through the route wrapper: each write is
 * undone with only what its own answer held, as the notice's Undo does. The rules are tested on
 * `undoGoalWrite`. */

let owner: Client;
let golden: GoldenSignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goal-undo-route");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

type Rows = Pick<Transaction, "id" | "version">[];
const named = (rows: Rows) => rows.map(({ id, version }) => ({ id, version }));

/** The page's data, without the version and time an Undo moves on. */
async function page({ cookie }: Pick<SignedIn, "cookie">) {
	const list = dataOf<GoalList>((await listGoals(cookie)).body);
	return {
		...list,
		items: list.items.map((goal) => ({ ...goal, version: 0, updatedAt: "" })),
	};
}

// AC-F06-17. One user, one write after another: each Undo leaves golden for the next.
test("every write, undone from its own answer, gives the page back as it was", async () => {
	const before = await page(golden);
	const vacation = golden.goal("vacation");
	const fund = golden.goal("emergencyFund");
	let version = 1;
	const change = async (input: unknown) => {
		const { status, body } = await changeGoal(vacation)(input, {
			...golden,
			version: String(version),
		});
		expect(status).toBe(200);
		const { goal, transactions } = dataOf<GoalWritten>(body);
		// The Undo is one version further on.
		version = goal.version + 1;
		return { goal, transactions };
	};
	const writes: [string, () => Promise<{ rows: Rows; goal: unknown }>][] = [
		[
			"take out",
			async () => {
				const { body } = await takeOut(vacation)(
					takeOutBody(200000, spentAt("IndiGo")),
					golden,
				);
				return { rows: dataOf<GoalWritten>(body).transactions, goal: null };
			},
		],
		[
			"share out",
			async () => {
				const input = shareBody([
					[vacation, 500000],
					[fund, 500000],
				]);
				const { body } = await shareOut(input, golden);
				return { rows: dataOf<GoalWritten>(body).transactions, goal: null };
			},
		],
		[
			"create",
			async () => {
				const { body } = await createGoal(
					goalBody({ opening: openingBody(200000) }),
					golden,
				);
				const { goal, transactions } = dataOf<GoalWritten>(body);
				return {
					rows: transactions,
					goal: { id: goal.id, version: goal.version, previous: null },
				};
			},
		],
		[
			"edit",
			async () => {
				const { goal } = await change({ name: "Trip", targetDate: null });
				return {
					rows: [],
					goal: {
						id: goal.id,
						version: goal.version,
						previous: { name: "Vacation", targetDate: "2027-03-31" },
					},
				};
			},
		],
		[
			"archive",
			async () => {
				const { goal, transactions } = await change(
					stateBody("archived", takeOutBody(500000, UNALLOCATED)),
				);
				return {
					rows: transactions,
					goal: {
						id: goal.id,
						version: goal.version,
						previous: WAS_ACTIVE,
					},
				};
			},
		],
	];
	for (const [name, write] of writes) {
		const { rows, goal } = await write();
		expect(await page(golden), name).not.toEqual(before);
		const { status, body } = await undoWrite(
			{ transactions: named(rows), goal },
			golden,
		);
		expect(status, name).toBe(200);
		expect(dataOf(body), name).toMatchObject({
			deletedTransactions: rows.length,
			currency: "INR",
		});
		expect(await page(golden), name).toEqual(before);
	}
}, 120_000);

// AC-F06-22
test("sent twice it answers 200 twice: the same with its key, and 0 deleted with another", async () => {
	const user = await goldenSignedIn(owner, users, "goal-undo-twice");
	const { body } = await takeOut(user.goal("vacation"))(
		takeOutBody(100, spentAt("IndiGo")),
		user,
	);
	const input = {
		transactions: named(dataOf<GoalWritten>(body).transactions),
		goal: null,
	};
	const { first, again } = await sentTwiceWithOneKey(
		undoWrite,
		input,
		user.cookie,
	);
	expect(dataOf(first.body)).toMatchObject({
		goals: [{ name: "Vacation", progressMinor: 500000 }],
		deletedTransactions: 2,
	});
	expect(again).toMatchObject({ status: 200, body: first.body });
	const third = await undoWrite(input, user);
	expect(third.status).toBe(200);
	expect(dataOf(third.body)).toEqual({
		goals: [],
		deletedTransactions: 0,
		currency: "INR",
	});
});

describe("refused, with nothing undone", () => {
	test("a row edited since is 409 version_conflict", async () => {
		const user = await goldenSignedIn(owner, users, "goal-undo-edited");
		const { body } = await takeOut(user.goal("vacation"))(
			takeOutBody(100, spentAt("IndiGo")),
			user,
		);
		const rows = dataOf<GoalWritten>(body).transactions;
		const expense = rows[1]!.id;
		const edited = await call(editTransaction, `/api/transactions/${expense}`, {
			method: "PATCH",
			cookie: user.cookie,
			params: { id: expense },
			headers: { "if-match": '"1"' },
			body: { note: "Flight" },
		});
		expect(edited.status).toBe(200);
		const before = await page(user);
		const refused = await undoWrite(
			{ transactions: named(rows), goal: null },
			user,
		);
		expect(refused.status).toBe(409);
		expect(errorOf(refused.body).code).toBe("version_conflict");
		expect(await page(user)).toEqual(before);
	});

	test("a create whose Goal has other Transactions is 409 has_dependents", async () => {
		const user = await freshUser(owner, users, "goal-undo-more");
		const created = await createGoal(goalBody(), user);
		const { goal } = dataOf<GoalWritten>(created.body);
		await addMoney(owner, user.id, goal.id, 100);
		const { status, body } = await undoWrite(
			{
				transactions: [],
				goal: { id: goal.id, version: 1, previous: null },
			},
			user,
		);
		expect(status).toBe(409);
		expect(errorOf(body)).toMatchObject({
			code: "has_dependents",
			message:
				"New laptop has other Transactions now, so it can't be undone. Delete it instead.",
			details: { count: 1 },
		});
	});

	test("an archive whose place was taken is 403 premium_required", async () => {
		const user = await freshUser(owner, users, "goal-undo-place");
		const { id } = await addGoal(owner, user.id);
		for (let n = 0; n < 2; n++) await addGoal(owner, user.id);
		await changeGoal(id)(stateBody("archived"), user);
		expect((await createGoal(goalBody(), user)).status).toBe(201);
		const { status, body } = await undoWrite(
			{ transactions: [], goal: { id, version: 2, previous: WAS_ACTIVE } },
			user,
		);
		expect(status).toBe(403);
		expect(errorOf(body)).toMatchObject({
			code: "premium_required",
			details: { limit: 3, current: 3 },
		});
	});

	test("a stale Goal, a Goal that is gone, a charge and an empty request", async () => {
		const user = await goldenSignedIn(owner, users, "goal-undo-others");
		const before = await page(user);
		const { rows } = await owner.query<{ id: string }>(
			`SELECT id FROM app.transactions
			 WHERE user_id = $1 AND source = 'subscription' LIMIT 1`,
			[user.userId],
		);
		const goal = (id: string, version: number) => ({
			transactions: [],
			goal: { id, version, previous: { name: "Old" } },
		});
		for (const [input, status, error] of [
			[
				goal(user.goal("vacation"), 7),
				409,
				{
					code: "version_conflict",
					details: { current: { name: "Vacation", version: 1 } },
				},
			],
			[goal(newId(), 1), 404, { code: "not_found" }],
			[
				{
					transactions: [{ id: rows[0]!.id, version: 1 }],
					goal: null,
				},
				422,
				{
					code: "validation_failed",
					fields: {
						transactions: "This change can't be undone any more.",
					},
				},
			],
			[{ transactions: [], goal: null }, 422, { code: "validation_failed" }],
		] as const) {
			const answer = await undoWrite(input, user);
			expect(answer.status).toBe(status);
			expect(errorOf(answer.body)).toMatchObject(error);
		}
		expect(await page(user)).toEqual(before);
	});
});
