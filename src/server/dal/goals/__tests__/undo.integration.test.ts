import { sql } from "drizzle-orm";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import {
	insertProfile,
	loadGolden,
	type LoadedGolden,
} from "../../../../../seed/load-golden";
import type { GoalList } from "@/lib/goals/answers";
import type { Transaction } from "@/lib/transactions/model";
import { transactionCreateSchema } from "@/lib/transactions/schemas";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import type { ProfiledContext } from "../../context";
import { createTransaction } from "../../transactions/create";
import { getTransaction } from "../../transactions/get";
import { rollup } from "../../transactions/rollup";
import { addExpense, asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { changeGoal } from "../change";
import { createGoal } from "../create";
import { shareOut, takeOut } from "../move";
import { listGoals } from "../read";
import { undoGoalWrite } from "../undo";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	refusalOf,
} from "./helpers";

/** `undoGoalWrite` (BR-F06-32, D-685, AC-F06-17, AC-F06-22) through the runtime role and RLS, at
 * the golden clock. Each case acts and undoes in one transaction that rolls back. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-undo"));
	other = await loadGolden(owner, await createUser(owner, "goal-undo-other"));
	users.push(golden.userId, other.userId);
});

afterAll(() => closeOwner(owner, users));

async function blankUser(label: string): Promise<string> {
	const userId = await createUser(owner, label);
	await insertProfile(owner, userId);
	users.push(userId);
	return userId;
}

const vacation = () => golden.goal("vacation");
const fund = () => golden.goal("emergencyFund");
const id = () => uuidV7At(GOLDEN_NOW);
const CANNOT = "This change can't be undone any more.";

type Fields = Record<string, unknown>;
type Scene = { tx: Tx; ctx: ProfiledContext };

const DATES = {
	currency: "INR",
	occurredAt: GOLDEN_NOW,
	occurredOn: "2026-11-02",
	createdAt: GOLDEN_NOW,
};
const UNALLOCATED = { kind: "unallocated" };
const expense = () => ({
	kind: "expense",
	id: id(),
	payee: "IndiGo",
	category: "travel",
});
const toGoal = (goalId: string) => ({ kind: "goal", id: id(), goalId });
const out = (amountMinor: number, to: Fields) => ({
	...DATES,
	withdrawalId: id(),
	amountMinor,
	to,
});
const change = (state: string, fields: Fields = {}) => ({
	state,
	changedAt: GOLDEN_NOW,
	...fields,
});
const ACTIVE = {
	state: "active",
	completedAt: null,
	completedMinor: null,
	archivedAt: null,
};

const named = (rows: readonly Pick<Transaction, "id" | "version">[]) =>
	rows.map(({ id: rowId, version }) => ({ id: rowId, version }));
const undo = (
	{ tx, ctx }: Scene,
	rows: readonly Pick<Transaction, "id" | "version">[],
	goal: unknown = null,
) => undoGoalWrite(tx, ctx, { transactions: named(rows), goal });

const as = <T>(
	userId: string,
	fn: (scene: Scene) => Promise<T>,
	limit: number | null = 3,
) => {
	const ctx = contextWithLimit(userId, limit);
	return asUser(userId, (tx) => fn({ tx, ctx })).then(({ result }) => result);
};
const onGolden = <T>(fn: (scene: Scene) => Promise<T>, limit?: number | null) =>
	as(golden.userId, fn, limit);

const contribute = async ({ tx, ctx }: Scene, goalId: string, amountMinor: number) =>
	(
		await createTransaction(
			tx,
			ctx,
			transactionCreateSchema.parse({
				...DATES,
				id: id(),
				type: "goal_contribution",
				amountMinor,
				goalId,
			}),
		)
	).row;

/** Everything a Goal write can move, without the version and time an Undo moves on. */
async function picture({ tx, ctx }: Scene) {
	const list = await listGoals(tx, ctx);
	const [months] = await rollup(tx, ctx, [{ filter: {}, by: "month" }] as const);
	return {
		list,
		months,
		goals: list.items.map((goal) => ({ ...goal, version: 0, updatedAt: "" })),
		summary: list.summary,
	};
}
const goalIn = (list: GoalList, goalId: string) =>
	list.items.find((goal) => goal.id === goalId)!;

// AC-F06-17: section 5's table, action by action, and back.
describe("each action on golden, and its Undo", () => {
	type Done = {
		rows: Pick<Transaction, "id" | "version">[];
		goal?: unknown;
	};
	type Case = {
		name: string;
		act: (scene: Scene) => Promise<Done>;
		vacation: Fields;
		fund?: Fields;
		unallocated: number;
		november?: Fields;
	};
	const taken =
		(to: () => Fields) =>
		async ({ tx, ctx }: Scene): Promise<Done> => ({
			rows: (await takeOut(tx, ctx, vacation(), out(200000, to()))).moved
				.transactions,
		});
	const cases: Case[] = [
		{
			name: "add 5,000.00 to Vacation",
			act: async (scene) => ({
				rows: [await contribute(scene, vacation(), 500000)],
			}),
			vacation: {
				progressMinor: 1000000,
				percentTenths: 333,
				requiredMonthlyMinor: 500000,
				startNowMinor: 0,
				paceStatus: "onTime",
			},
			unallocated: 8436300,
		},
		{
			name: "take 2,000.00 out, to unallocated",
			act: taken(() => UNALLOCATED),
			vacation: {
				progressMinor: 300000,
				percentTenths: 100,
				requiredMonthlyMinor: 675000,
				startNowMinor: 700000,
			},
			unallocated: 9136300,
			november: { toGoalsMinor: -200000, spendingMinor: 1842000 },
		},
		{
			name: "take 2,000.00 out, spent at IndiGo",
			act: taken(expense),
			vacation: { progressMinor: 300000, percentTenths: 100 },
			unallocated: 8936300,
			november: { spendingMinor: 2042000 },
		},
		{
			name: "move 2,000.00 to Emergency fund",
			act: taken(() => toGoal(fund())),
			vacation: { progressMinor: 300000, percentTenths: 100 },
			fund: { progressMinor: 1200000, percentTenths: 120 },
			unallocated: 8936300,
		},
		{
			name: "share out 5,000.00 each",
			act: async ({ tx, ctx }) => ({
				rows: (
					await shareOut(tx, ctx, {
						...DATES,
						items: [vacation(), fund()].map((goalId) => ({
							id: id(),
							goalId,
							amountMinor: 500000,
						})),
					})
				).moved.transactions,
			}),
			vacation: { progressMinor: 1000000, percentTenths: 333 },
			fund: { progressMinor: 1500000, percentTenths: 150 },
			unallocated: 7936300,
		},
		{
			name: "archive and return 5,000.00",
			act: async ({ tx, ctx }) => {
				const { goal, transactions } = await changeGoal(
					tx,
					ctx,
					vacation(),
					1,
					change("archived", {
						money: { kind: "take-out", ...out(500000, UNALLOCATED) },
					}),
				);
				return {
					rows: transactions,
					goal: { id: goal.id, version: goal.version, previous: ACTIVE },
				};
			},
			vacation: { state: "archived", progressMinor: 0 },
			unallocated: 9436300,
			november: { toGoalsMinor: -500000 },
		},
	];

	test.each(cases)("$name", async (each) => {
		const { before, during, after, answer } = await onGolden(async (scene) => {
			const before = await picture(scene);
			const { rows, goal = null } = await each.act(scene);
			const during = await picture(scene);
			const answer = await undo(scene, rows, goal);
			return { before, during, answer, after: await picture(scene) };
		});
		expect(goalIn(during.list, vacation())).toMatchObject(each.vacation);
		if (each.fund) expect(goalIn(during.list, fund())).toMatchObject(each.fund);
		expect(during.summary.unallocatedAllTimeMinor).toBe(each.unallocated);
		if (each.november) expect(during.months.at(-1)).toMatchObject(each.november);

		expect(after.goals).toEqual(before.goals);
		expect(after.summary).toEqual(before.summary);
		expect(after.months).toEqual(before.months);
		expect(answer.currency).toBe("INR");
		expect(answer.goals.length).toBeGreaterThan(0);
		for (const goal of answer.goals)
			expect(goal).toEqual(goalIn(after.list, goal.id));
	});
});

describe("the rows", () => {
	test("says how many it deleted; money alone leaves every version", async () => {
		const answer = await onGolden(async (scene) => {
			const { moved } = await takeOut(
				scene.tx,
				scene.ctx,
				vacation(),
				out(100, toGoal(fund())),
			);
			return undo(scene, moved.transactions);
		});
		expect(answer.deletedTransactions).toBe(2);
		expect(answer.goals.map((goal) => [goal.name, goal.version])).toEqual([
			["Vacation", 1],
			["Emergency fund", 1],
		]);
	});

	test("one edited since is 409, and nothing is undone", async () => {
		const { refused, left } = await onGolden(async (scene) => {
			const { moved } = await takeOut(
				scene.tx,
				scene.ctx,
				vacation(),
				out(100, expense()),
			);
			const [first, second] = moved.transactions;
			await scene.tx.execute(
				sql`UPDATE app.transactions SET note = 'x', version = 2 WHERE id = ${second!.id}`,
			);
			const refused = await refusalOf(undo(scene, moved.transactions));
			return { refused, left: await getTransaction(scene.tx, first!.id) };
		});
		expect(refused).toMatchObject({ code: "version_conflict", details: {} });
		expect(left).not.toBeNull();
	});

	test("one deleted since is skipped and the rest go; sent twice it answers 200 twice", async () => {
		const [first, again] = await onGolden(async (scene) => {
			const a = await contribute(scene, vacation(), 100);
			const b = await contribute(scene, fund(), 100);
			await scene.tx.execute(
				sql`DELETE FROM app.transactions WHERE id = ${a.id}`,
			);
			return [await undo(scene, [a, b]), await undo(scene, [a, b])];
		});
		expect(first).toMatchObject({
			deletedTransactions: 1,
			goals: [{ name: "Emergency fund" }],
		});
		expect(again).toEqual({
			goals: [],
			deletedTransactions: 0,
			currency: "INR",
		});
	});

	test("another user's rows are skipped, and stay", async () => {
		const theirs = { id: other.id(22), version: 1 };
		const answer = await onGolden((scene) => undo(scene, [theirs]));
		expect(answer.deletedTransactions).toBe(0);
		const { rows } = await owner.query(
			"SELECT count(*)::int AS n FROM app.transactions WHERE id = $1",
			[theirs.id],
		);
		expect(rows).toEqual([{ n: 1 }]);
	});

	const rejected = {
		code: "validation_failed",
		fields: { transactions: CANNOT },
	};

	// golden #1 is income and #8 a Subscription charge, or whichever rows have those types.
	test("a charge, an income, a refund and an expense alone are refused", async () => {
		const { rows } = await owner.query<{ id: string; kind: string }>(
			`SELECT DISTINCT ON (kind) id, kind FROM (
			   SELECT id, CASE WHEN source = 'subscription' THEN 'charge' ELSE type END AS kind
			   FROM app.transactions WHERE user_id = $1 AND goal_id IS NULL) AS t`,
			[golden.userId],
		);
		expect(rows.map((row) => row.kind).sort()).toEqual([
			"charge",
			"expense",
			"income",
			"refund",
		]);
		for (const row of rows) {
			expect(
				await refusalOf(
					onGolden((scene) => undo(scene, [{ id: row.id, version: 1 }])),
				),
			).toMatchObject(rejected);
		}
	});

	test("an expense needs a withdrawal of its amount in the request, still there", async () => {
		const refuse = (
			pick: (
				scene: Scene,
				rows: Transaction[],
			) => Promise<Pick<Transaction, "id" | "version">[]>,
		) =>
			refusalOf(
				onGolden(async (scene) => {
					const { moved } = await takeOut(
						scene.tx,
						scene.ctx,
						vacation(),
						out(100, expense()),
					);
					return undo(scene, await pick(scene, moved.transactions));
				}),
			);
		const add = async ({ tx }: Scene, amountMinor: number) => ({
			id: await addExpense(tx, golden.userId, {
				id: id(),
				payee: "Other",
				amountMinor,
				occurredOn: "2026-11-02",
			}),
			version: 1,
		});
		// The expense alone.
		expect(await refuse(async (_s, rows) => [rows[1]!])).toMatchObject(rejected);
		// Its withdrawal is gone.
		expect(
			await refuse(async ({ tx }, rows) => {
				await tx.execute(
					sql`DELETE FROM app.transactions WHERE id = ${rows[0]!.id}`,
				);
				return rows;
			}),
		).toMatchObject(rejected);
		// Another amount.
		expect(
			await refuse(async (scene, rows) => [rows[0]!, await add(scene, 99)]),
		).toMatchObject(rejected);
		// Two expenses.
		expect(
			await refuse(async (scene, rows) => [...rows, await add(scene, 100)]),
		).toMatchObject(rejected);
	});

	test("an income, a refund or a charge is refused beside a withdrawal of its amount too", async () => {
		const { rows: others } = await owner.query<{ id: string; amount: number }>(
			`SELECT DISTINCT ON (kind) id, amount FROM (
			   SELECT id, amount_minor::int AS amount,
			     CASE WHEN source = 'subscription' THEN 'charge' ELSE type END AS kind
			   FROM app.transactions
			   WHERE user_id = $1 AND (source = 'subscription' OR type IN ('income', 'refund'))
			 ) AS t ORDER BY kind, id`,
			[golden.userId],
		);
		expect(others).toHaveLength(3);
		for (const { id: rowId, amount } of others) {
			const refused = refusalOf(
				onGolden(async (scene) => {
					// Enough in the Goal for the largest of them, the salary.
					await contribute(scene, vacation(), amount);
					const { moved } = await takeOut(
						scene.tx,
						scene.ctx,
						vacation(),
						out(amount, UNALLOCATED),
					);
					return undo(scene, [
						...moved.transactions,
						{ id: rowId, version: 1 },
					]);
				}),
			);
			expect(await refused).toMatchObject(rejected);
		}
	});

	test("removing a contribution that was since taken out would go below zero", async () => {
		const refused = refusalOf(
			onGolden(async (scene) => {
				const row = await contribute(scene, vacation(), 1000);
				await takeOut(
					scene.tx,
					scene.ctx,
					vacation(),
					out(500001, UNALLOCATED),
				);
				return undo(scene, [row]);
			}),
		);
		expect(await refused).toMatchObject(rejected);
	});

	test("removing it to exactly zero is allowed", async () => {
		const answer = await onGolden(async (scene) => {
			const row = await contribute(scene, vacation(), 1000);
			await takeOut(scene.tx, scene.ctx, vacation(), out(500000, UNALLOCATED));
			return undo(scene, [row]);
		});
		expect(answer.goals[0]?.progressMinor).toBe(0);
	});

	test("a contribution stays on a Goal that ended since, so neither row of a move goes", async () => {
		const refused = refusalOf(
			onGolden(async (scene) => {
				const { tx, ctx } = scene;
				const { moved } = await takeOut(
					tx,
					ctx,
					vacation(),
					out(100, toGoal(fund())),
				);
				await changeGoal(tx, ctx, fund(), 1, change("archived"));
				return undo(scene, moved.transactions);
			}),
		);
		expect(await refused).toMatchObject({
			code: "goal_read_only",
			message: CANNOT,
			details: { goalId: fund(), state: "archived", locked: false },
		});
	});

	test("a withdrawal goes back into an ended Goal", async () => {
		const answer = await onGolden(async (scene) => {
			const { tx, ctx } = scene;
			await changeGoal(tx, ctx, vacation(), 1, change("archived"));
			const { moved } = await takeOut(
				tx,
				ctx,
				vacation(),
				out(100, UNALLOCATED),
			);
			return undo(scene, moved.transactions);
		});
		expect(answer.goals[0]).toMatchObject({
			state: "archived",
			progressMinor: 500000,
		});
	});

	test("a locked Goal gives back neither kind of row", async () => {
		for (const amount of [100, -100]) {
			const refused = refusalOf(
				onGolden(async ({ tx, ctx }) => {
					const row =
						amount > 0 ?
							await contribute({ tx, ctx }, vacation(), amount)
						:	(
								await takeOut(
									tx,
									ctx,
									vacation(),
									out(-amount, UNALLOCATED),
								)
							).moved.transactions[0]!;
					const lapsed = contextWithLimit(golden.userId, 1);
					return undo({ tx, ctx: lapsed }, [row]);
				}),
			);
			expect(await refused).toMatchObject({
				code: "goal_read_only",
				details: { goalId: vacation(), locked: true },
			});
		}
	});
});

describe("an edit", () => {
	const edited = (input: Fields, previous: Fields, limit?: number) =>
		onGolden(async ({ tx, ctx }) => {
			const { goal } = await changeGoal(tx, ctx, vacation(), 1, input);
			const scene = {
				tx,
				ctx: limit ? contextWithLimit(golden.userId, limit) : ctx,
			};
			return undo(scene, [], {
				id: goal.id,
				version: goal.version,
				previous,
			});
		});

	test("puts back the values it names, and only those", async () => {
		const answer = await edited(
			{
				name: "Trip",
				targetMinor: 100,
				currency: "INR",
				targetDate: null,
				icon: "car",
				color: "pink",
			},
			{
				targetMinor: 3000000,
				currency: "INR",
				targetDate: "2027-03-31",
				icon: "plane",
			},
		);
		expect(answer).toMatchObject({
			deletedTransactions: 0,
			goals: [
				{
					name: "Trip",
					targetMinor: 3000000,
					targetDate: "2027-03-31",
					icon: "plane",
					color: "pink",
					version: 3,
					updatedAt: GOLDEN_NOW,
				},
			],
		});
	});

	test("may put back no date, or one that has passed, but none past 30 years", async () => {
		const date = async (targetDate: string | null) =>
			edited({ targetDate: "2027-12-31" }, { targetDate });
		expect((await date(null)).goals[0]?.targetDate).toBeNull();
		expect((await date("2026-10-01")).goals[0]).toMatchObject({
			targetDate: "2026-10-01",
			requiredStatus: "passed",
		});
		expect((await refusalOf(date("2056-12-01"))).fields).toEqual({
			"goal.previous.targetDate": CANNOT,
		});
	});

	test("needs an active, unlocked Goal", async () => {
		expect(
			await refusalOf(edited({ name: "Trip" }, { name: "Vacation" }, 1)),
		).toMatchObject({
			code: "goal_read_only",
			message: CANNOT,
			details: { goalId: vacation(), locked: true },
		});
		const ended = refusalOf(
			onGolden(async (scene) => {
				await changeGoal(
					scene.tx,
					scene.ctx,
					vacation(),
					1,
					change("archived"),
				);
				return undo(scene, [], {
					id: vacation(),
					version: 2,
					previous: { name: "Old" },
				});
			}),
		);
		expect((await ended).code).toBe("goal_read_only");
	});

	test("in another currency is refused", async () => {
		const refused = refusalOf(
			edited({ name: "Trip" }, { targetMinor: 5, currency: "USD" }),
		);
		expect((await refused).code).toBe("currency_mismatch");
	});
});

describe("a state", () => {
	/** A user with one Goal of 30,000.00 that holds it all. */
	async function full(label: string) {
		const userId = await blankUser(label);
		const { id: goalId } = await addGoal(owner, userId);
		await addMoney(owner, userId, goalId, 3000000);
		return { userId, goalId };
	}

	test("complete, with its money spent, goes back whole", async () => {
		const { userId, goalId } = await full("goal-undo-complete");
		const { before, after } = await as(userId, async (scene) => {
			const before = await picture(scene);
			const { goal, transactions } = await changeGoal(
				scene.tx,
				scene.ctx,
				goalId,
				1,
				change("completed", {
					money: { kind: "take-out", ...out(3000000, expense()) },
				}),
			);
			await undo(scene, transactions, {
				id: goalId,
				version: goal.version,
				previous: ACTIVE,
			});
			return { before, after: await picture(scene) };
		});
		expect(after.goals).toEqual(before.goals);
		expect(after.summary).toEqual(before.summary);
		expect(after.list.items[0]?.version).toBe(3);
	});

	test.each([
		["completed", COMPLETED],
		["archived", ARCHIVED],
	])("reopen goes back to %s, with its time and amount", async (_l, ended) => {
		const userId = await blankUser(`goal-undo-reopen-${_l}`);
		const goal = await addGoal(owner, userId, ended);
		const answer = await as(userId, async (scene) => {
			await changeGoal(scene.tx, scene.ctx, goal.id, 1, change("active"));
			const { state, completedAt, completedMinor, archivedAt } = goal;
			return undo(scene, [], {
				id: goal.id,
				version: 2,
				previous: { state, completedAt, completedMinor, archivedAt },
			});
		});
		expect(answer.goals[0]).toMatchObject({
			...ended,
			completedMinor: goal.completedMinor,
			version: 3,
		});
	});

	const CREATED = "2026-09-01T06:30:00.000Z";
	const completedAs = (completedAt: string, completedMinor = 3000000) => ({
		state: "completed",
		completedAt,
		completedMinor,
		archivedAt: null,
	});
	const archivedAs = (archivedAt: string) => ({
		state: "archived",
		completedAt: null,
		completedMinor: null,
		archivedAt,
	});

	test.each<[string, Fields, string | null]>([
		["at its creation", completedAs(CREATED), null],
		["at the request clock", archivedAs(GOLDEN_NOW), null],
		[
			"a moment before its creation",
			completedAs("2026-09-01T06:29:59.999Z"),
			"completedAt",
		],
		["a moment after now", archivedAs("2026-11-02T06:30:00.001Z"), "archivedAt"],
		["below the target", completedAs(GOLDEN_NOW, 2999999), "completedMinor"],
		["at more than the target", completedAs(GOLDEN_NOW, 9999999), null],
	])("an ended state %s", async (_label, previous, field) => {
		const run = onGolden((scene) =>
			undo(scene, [], { id: vacation(), version: 1, previous }),
		);
		if (field === null) expect((await run).goals[0]).toMatchObject(previous);
		else
			expect((await refusalOf(run)).fields).toEqual({
				[`goal.previous.${field}`]: CANNOT,
			});
	});

	// BR-F06-10: a Goal made on a device clock 4 minutes ahead ended when it was made.
	test.each([
		["at", 0, true],
		["after", 1, false],
	])(
		"one that ended %s a creation ahead of the request clock",
		async (_label, ms, accepted) => {
			const userId = await blankUser(`goal-undo-ahead-${ms}`);
			const created = Date.parse(GOLDEN_NOW) + 4 * 60_000;
			const createdAt = new Date(created).toISOString();
			const { id: goalId } = await addGoal(owner, userId, {
				createdAt,
				updatedAt: createdAt,
			});
			const run = as(userId, (scene) =>
				undo(scene, [], {
					id: goalId,
					version: 1,
					previous: archivedAs(new Date(created + ms).toISOString()),
				}),
			);
			if (accepted) expect((await run).goals[0]?.archivedAt).toBe(createdAt);
			else
				expect((await refusalOf(run)).fields).toEqual({
					"goal.previous.archivedAt": CANNOT,
				});
		},
	);

	test("only between active and ended", async () => {
		const pair = (goal: Fields | null, previous: Fields) =>
			refusalOf(
				onGolden(async (scene) => {
					if (goal)
						await changeGoal(scene.tx, scene.ctx, vacation(), 1, goal);
					return undo(scene, [], {
						id: vacation(),
						version: goal ? 2 : 1,
						previous,
					});
				}, null),
			);
		for (const refused of [
			pair(null, ACTIVE),
			pair(change("archived"), completedAs(GOLDEN_NOW)),
			pair(change("archived"), archivedAs(CREATED)),
		]) {
			expect((await refused).fields).toEqual({
				"goal.previous.state": CANNOT,
			});
		}
	});

	test("back to active needs a free place", async () => {
		const userId = await blankUser("goal-undo-slot");
		const goals: Awaited<ReturnType<typeof addGoal>>[] = [];
		for (let n = 0; n < 3; n++) goals.push(await addGoal(owner, userId));
		const { refused, list } = await as(userId, async (scene) => {
			const { tx, ctx } = scene;
			await changeGoal(tx, ctx, goals[0]!.id, 1, change("archived"));
			await createGoal(tx, ctx, {
				id: id(),
				name: "New",
				targetMinor: 100,
				currency: "INR",
				icon: "car",
				color: "blue",
				createdAt: GOLDEN_NOW,
			});
			const refused = await refusalOf(
				undo(scene, [], {
					id: goals[0]!.id,
					version: 2,
					previous: ACTIVE,
				}),
			);
			return { refused, list: await listGoals(tx, ctx) };
		});
		expect(refused).toMatchObject({
			code: "premium_required",
			details: { limit: 3, current: 3 },
		});
		expect(goalIn(list, goals[0]!.id).state).toBe("archived");
	});

	test("money that moved to another Goal comes back with it", async () => {
		const { before, after } = await onGolden(async (scene) => {
			const before = await picture(scene);
			const { transactions } = await changeGoal(
				scene.tx,
				scene.ctx,
				vacation(),
				1,
				change("archived", {
					money: { kind: "take-out", ...out(500000, toGoal(fund())) },
				}),
			);
			await undo(scene, transactions, {
				id: vacation(),
				version: 2,
				previous: ACTIVE,
			});
			return { before, after: await picture(scene) };
		});
		expect(after.goals).toEqual(before.goals);
	});

	// The locks are judged by what Undo leaves: once Vacation ends again, the limit fits.
	test("a state that frees a place unlocks the Goal its rows are on", async () => {
		const answer = await onGolden(async ({ tx, ctx }) => {
			const row = await contribute({ tx, ctx }, vacation(), 100);
			const lapsed = contextWithLimit(golden.userId, 1);
			return undo({ tx, ctx: lapsed }, [row], {
				id: fund(),
				version: 1,
				previous: archivedAs(GOLDEN_NOW),
			});
		});
		expect(answer.goals.map((goal) => [goal.name, goal.locked])).toEqual([
			["Vacation", false],
			["Emergency fund", false],
		]);
	});
});

describe("a create", () => {
	const made = async ({ tx, ctx }: Scene, amountMinor?: number) =>
		(
			await createGoal(tx, ctx, {
				id: id(),
				name: "New laptop",
				targetMinor: 8000000,
				currency: "INR",
				icon: "laptop",
				color: "purple",
				createdAt: GOLDEN_NOW,
				...(amountMinor && {
					opening: {
						id: id(),
						amountMinor,
						occurredAt: GOLDEN_NOW,
						occurredOn: "2026-11-02",
					},
				}),
			})
		).written;
	const gone = (goalId: string) => ({ id: goalId, version: 1, previous: null });

	test.each([undefined, 200000])(
		"goes, with its opening amount of %s, and answers again",
		async (amount) => {
			const { before, first, again, after } = await onGolden(async (scene) => {
				const before = await picture(scene);
				const { goal, transactions } = await made(scene, amount);
				const first = await undo(scene, transactions, gone(goal.id));
				const again = await undo(scene, transactions, gone(goal.id));
				return { before, first, again, after: await picture(scene) };
			});
			expect(first).toEqual({
				goals: [],
				deletedTransactions: amount ? 1 : 0,
				currency: "INR",
			});
			expect(again).toEqual({ ...first, deletedTransactions: 0 });
			expect(after).toEqual(before);
		},
	);

	test("with a Transaction it does not list is has_dependents, with how many there are", async () => {
		for (const listed of [true, false]) {
			const refused = refusalOf(
				onGolden(async (scene) => {
					const { goal, transactions } = await made(scene, 200000);
					if (listed) await contribute(scene, goal.id, 100);
					return undo(scene, listed ? transactions : [], gone(goal.id));
				}),
			);
			expect(await refused).toMatchObject({
				code: "has_dependents",
				message:
					"New laptop has other Transactions now, so it can't be undone. Delete it instead.",
				details: { count: listed ? 2 : 1 },
			});
		}
	});

	test("takes no row of another Goal, and no withdrawal", async () => {
		const rejected = { fields: { transactions: CANNOT } };
		const elsewhere = refusalOf(
			onGolden(async (scene) => {
				const { goal } = await made(scene);
				const row = await contribute(scene, vacation(), 100);
				return undo(scene, [row], gone(goal.id));
			}),
		);
		expect(await elsewhere).toMatchObject(rejected);
		const withdrawal = refusalOf(
			onGolden(async (scene) => {
				const { goal } = await made(scene, 200000);
				const { moved } = await takeOut(
					scene.tx,
					scene.ctx,
					goal.id,
					out(100, UNALLOCATED),
				);
				return undo(scene, moved.transactions, gone(goal.id));
			}),
		);
		expect(await withdrawal).toMatchObject(rejected);
	});

	test("of a Goal that has since locked still goes", async () => {
		const answer = await onGolden(async (scene) => {
			const { goal, transactions } = await made(scene, 200000);
			const ctx = contextWithLimit(golden.userId, 1);
			return undo({ tx: scene.tx, ctx }, transactions, gone(goal.id));
		});
		expect(answer.deletedTransactions).toBe(1);
	});

	test("of a Goal edited since is 409 with the Goal", async () => {
		const refused = refusalOf(
			onGolden(async (scene) => {
				const { goal } = await made(scene);
				await changeGoal(scene.tx, scene.ctx, goal.id, 1, { name: "PC" });
				return undo(scene, [], gone(goal.id));
			}),
		);
		expect(await refused).toMatchObject({
			code: "version_conflict",
			details: { current: { name: "PC", version: 2, currency: "INR" } },
		});
	});
});

describe("the Goal named", () => {
	test("gone, unknown or another user's is 404 for an edit or a state", async () => {
		for (const goalId of [id(), other.goal("vacation")]) {
			for (const previous of [{ name: "Old" }, ACTIVE]) {
				const run = onGolden((scene) =>
					undo(scene, [], { id: goalId, version: 1, previous }),
				);
				expect((await refusalOf(run)).code).toBe("not_found");
			}
		}
	});

	test("another user's, as a create to undo, is left alone", async () => {
		const goal = {
			id: other.goal("vacation"),
			version: 1,
			previous: null,
		};
		const answer = await onGolden((scene) => undo(scene, [], goal));
		expect(answer.goals).toEqual([]);
		const { rows } = await owner.query(
			"SELECT count(*)::int AS n FROM app.goals WHERE id = $1",
			[goal.id],
		);
		expect(rows).toEqual([{ n: 1 }]);
	});

	test("changed since is 409, and its rows stay", async () => {
		const { refused, rows } = await onGolden(async (scene) => {
			const { transactions } = await changeGoal(
				scene.tx,
				scene.ctx,
				vacation(),
				1,
				change("archived", {
					money: { kind: "take-out", ...out(500000, UNALLOCATED) },
				}),
			);
			const refused = await refusalOf(
				undo(scene, transactions, {
					id: vacation(),
					version: 1,
					previous: ACTIVE,
				}),
			);
			return {
				refused,
				rows: await getTransaction(scene.tx, transactions[0]!.id),
			};
		});
		expect(refused).toMatchObject({
			code: "version_conflict",
			details: { current: { state: "archived", version: 2 } },
		});
		expect(rows).not.toBeNull();
	});

	test("already put back answers again, for a state and an edit, and changes nothing", async () => {
		for (const [input, previous] of [
			[change("archived"), ACTIVE],
			[{ name: "Trip" }, { name: "Vacation" }],
			[
				{ targetMinor: 5, currency: "INR" },
				{ targetMinor: 3000000, currency: "INR" },
			],
		] as const) {
			const [first, again] = await onGolden(async (scene) => {
				await changeGoal(scene.tx, scene.ctx, vacation(), 1, input);
				const goal = { id: vacation(), version: 2, previous };
				return [await undo(scene, [], goal), await undo(scene, [], goal)];
			});
			expect(first?.goals[0]?.version).toBe(3);
			expect(again).toEqual(first);
		}
	});

	test("two versions on is 409, even when the values are the same again", async () => {
		const run = onGolden(async (scene) => {
			const { tx, ctx } = scene;
			for (const [version, name] of ["Trip", "Other", "Vacation"].entries())
				await changeGoal(tx, ctx, vacation(), version + 1, { name });
			return undo(scene, [], {
				id: vacation(),
				version: 2,
				previous: { name: "Vacation" },
			});
		});
		expect(await refusalOf(run)).toMatchObject({
			code: "version_conflict",
			details: { current: { version: 4 } },
		});
	});

	test("one version on but different is still 409", async () => {
		const run = onGolden(async (scene) => {
			await changeGoal(scene.tx, scene.ctx, vacation(), 1, { name: "Trip" });
			return undo(scene, [], {
				id: vacation(),
				version: 1,
				previous: { name: "Vacation" },
			});
		});
		expect((await refusalOf(run)).code).toBe("version_conflict");
	});
});

test("an empty request, and a create with two rows, are refused by their shape", async () => {
	expect((await refusalOf(onGolden((scene) => undo(scene, [])))).code).toBe(
		"validation_failed",
	);
	const rows = [id(), id()].map((rowId) => ({ id: rowId, version: 1 }));
	const goal = { id: vacation(), version: 1, previous: null };
	expect(
		(await refusalOf(onGolden((scene) => undo(scene, rows, goal)))).fields,
	).toEqual({ transactions: "Send only the opening amount." });
});

test("a refused Undo of a state and its money leaves both, once committed", async () => {
	const userId = await blankUser("goal-undo-rollback");
	const { id: goalId } = await addGoal(owner, userId, ARCHIVED);
	const ctx = contextWithLimit(userId, 3);
	// The contribution's own Goal is archived, so its removal is refused after the state is judged.
	const target = await addGoal(owner, userId, ARCHIVED);
	const row = await addMoney(owner, userId, target.id, 500);
	const refused = await refusalOf(
		withUser(ctx, "write", (tx) =>
			undoGoalWrite(tx, ctx, {
				transactions: [{ id: row, version: 1 }],
				goal: { id: goalId, version: 1, previous: ACTIVE },
			}),
		),
	);
	expect(refused.code).toBe("goal_read_only");
	const { rows } = await owner.query(
		`SELECT state, version, (SELECT count(*)::int FROM app.transactions
		   WHERE user_id = $1) AS rows FROM app.goals WHERE id = $2`,
		[userId, goalId],
	);
	expect(rows).toEqual([{ state: "archived", version: 1, rows: 1 }]);
});

test("an Undo that waited on a withdrawal is judged by what is left", async () => {
	const userId = await blankUser("goal-undo-wait");
	const { id: goalId } = await addGoal(owner, userId);
	const row = await addMoney(owner, userId, goalId, 500);
	const ctx = contextWithLimit(userId, 3);
	const refused = await holdingGoal(
		owner,
		userId,
		goalId,
		(holder) =>
			holder.query(
				`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type,
				   amount_minor, occurred_at, occurred_on, goal_id, source, demo, version)
				 SELECT $1, user_id, created_at, updated_at, 'goal_withdrawal', 1, occurred_at,
				   occurred_on, goal_id, source, demo, version
				 FROM app.transactions WHERE id = $2`,
				[id(), row],
			),
		() =>
			refusalOf(
				withUser(ctx, "write", (tx) =>
					undoGoalWrite(tx, ctx, {
						transactions: [{ id: row, version: 1 }],
						goal: null,
					}),
				),
			),
	);
	expect(refused.fields).toEqual({ transactions: CANNOT });
});

test("an Undo of a row that moved to another Goal while it waited is a version conflict", async () => {
	const userId = await blankUser("goal-undo-moved");
	const { id: goalId } = await addGoal(owner, userId);
	const elsewhere = await addGoal(owner, userId);
	const row = await addMoney(owner, userId, goalId, 500);
	const ctx = contextWithLimit(userId, 3);
	// The other Goal was never locked, so its money cannot be judged.
	const refused = await holdingGoal(
		owner,
		userId,
		goalId,
		(holder) =>
			holder.query(
				"UPDATE app.transactions SET goal_id = $2, version = 2 WHERE id = $1",
				[row, elsewhere.id],
			),
		() =>
			refusalOf(
				withUser(ctx, "write", (tx) =>
					undoGoalWrite(tx, ctx, {
						transactions: [{ id: row, version: 2 }],
						goal: null,
					}),
				),
			),
	);
	expect(refused.code).toBe("version_conflict");
	const { rows } = await owner.query(
		"SELECT goal_id FROM app.transactions WHERE id = $1",
		[row],
	);
	expect(rows).toEqual([{ goal_id: elsewhere.id }]);
});
