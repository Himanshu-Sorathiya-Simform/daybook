import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import {
	insertProfile,
	loadGolden,
	type LoadedGolden,
} from "../../../../../seed/load-golden";
import type { GoalList } from "@/lib/goals/answers";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { shareOut, takeOut } from "../move";
import { listGoals } from "../read";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	refusalOf,
} from "./helpers";

/** `takeOut` and `shareOut` (BR-F06-25, BR-F06-26, BR-F06-44) through the runtime role and RLS, at
 * the golden clock. Section 5's figures for each action, and its Undo, are in the Undo tests. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
/** The golden user's ended Goals, each with 1,000.00 in it. */
let completed: string;
let archived: string;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-move"));
	other = await loadGolden(owner, await createUser(owner, "goal-move-other"));
	users.push(golden.userId, other.userId);
	const add = async (name: string, fields: object) => {
		const { id } = await addGoal(owner, golden.userId, { name, ...fields });
		await addMoney(owner, golden.userId, id, 100000);
		return id;
	};
	completed = await add("Sofa", COMPLETED);
	archived = await add("Boat", ARCHIVED);
});

afterAll(() => closeOwner(owner, users));

const vacation = () => golden.goal("vacation");
const fund = () => golden.goal("emergencyFund");
const id = () => uuidV7At(GOLDEN_NOW);

type Fields = Record<string, unknown>;
type Options = { limit?: number | null; before?: (tx: Tx) => Promise<unknown> };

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
const out = <T extends Fields>(amountMinor: number, to: T, fields: Fields = {}) => ({
	...DATES,
	withdrawalId: id(),
	amountMinor,
	to,
	...fields,
});
const share = (items: [string, number][], fields: Fields = {}) => ({
	...DATES,
	items: items.map(([goalId, amountMinor]) => ({
		id: id(),
		goalId,
		amountMinor,
	})),
	...fields,
});

const run = async <T>(
	fn: (tx: Tx, ctx: ReturnType<typeof contextWithLimit>) => Promise<T>,
	{ limit = 3, before }: Options = {},
) => {
	const ctx = contextWithLimit(golden.userId, limit);
	const { result } = await asUser(golden.userId, async (tx) => {
		await before?.(tx);
		const was = await listGoals(tx, ctx);
		const answer = await fn(tx, ctx);
		return { ...answer, was, list: await listGoals(tx, ctx) };
	});
	return result;
};
const take = (goalId: string, input: unknown, options?: Options) =>
	run((tx, ctx) => takeOut(tx, ctx, goalId, input), options);
const shareAll = (input: unknown, options?: Options) =>
	run((tx, ctx) => shareOut(tx, ctx, input), options);
const progress = (list: GoalList, goalId: string) =>
	list.items.find((goal) => goal.id === goalId)?.progressMinor;

/** A user with a profile and Goals of 1,000.00 each. */
async function goalsOf(label: string, count: number) {
	const userId = await createUser(owner, label);
	await insertProfile(owner, userId);
	users.push(userId);
	const goals: string[] = [];
	for (let n = 0; n < count; n++) {
		const goal = await addGoal(owner, userId);
		await addMoney(owner, userId, goal.id, 100000);
		goals.push(goal.id);
	}
	const ctx = contextWithLimit(userId, null);
	return {
		userId,
		goals,
		take: (goalId: string, input: unknown) =>
			withUser(ctx, "write", (tx) => takeOut(tx, ctx, goalId, input)),
		share: (input: unknown) =>
			withUser(ctx, "write", (tx) => shareOut(tx, ctx, input)),
		rows: async () =>
			(
				await owner.query<{ n: number }>(
					"SELECT count(*)::int AS n FROM app.transactions WHERE user_id = $1",
					[userId],
				)
			).rows[0]!.n,
		progress: async () =>
			(await asUser(userId, (tx) => listGoals(tx, ctx))).result.items.map(
				(goal) => goal.progressMinor,
			),
	};
}

describe("take out", () => {
	test("to unallocated writes one withdrawal and answers its Goal", async () => {
		const input = out(200000, UNALLOCATED);
		const { moved, created } = await take(vacation(), input);
		expect(created).toBe(true);
		expect(moved.currency).toBe("INR");
		expect(moved.goals.map((goal) => [goal.id, goal.progressMinor])).toEqual([
			[vacation(), 300000],
		]);
		expect(moved.goals[0]?.version).toBe(1);
		expect(moved.transactions).toEqual([
			expect.objectContaining({
				id: input.withdrawalId,
				type: "goal_withdrawal",
				amountMinor: 200000,
				goalId: vacation(),
				occurredAt: GOLDEN_NOW,
				occurredOn: "2026-11-02",
				createdAt: GOLDEN_NOW,
				source: "manual",
				demo: false,
				note: null,
			}),
		]);
	});

	test("as an expense writes both rows with the same amount and times", async () => {
		const to = expense();
		const { moved } = await take(vacation(), out(200000, to));
		expect(moved.goals).toHaveLength(1);
		const [withdrawal, spent] = moved.transactions;
		expect(spent).toMatchObject({
			id: to.id,
			type: "expense",
			payee: "IndiGo",
			category: "travel",
			goalId: null,
			description: null,
		});
		for (const field of [
			"amountMinor",
			"occurredAt",
			"occurredOn",
			"createdAt",
		] as const)
			expect(spent?.[field]).toBe(withdrawal?.[field]);
	});

	test("to another Goal answers both, in the page's order", async () => {
		const { moved, list } = await take(fund(), out(200000, toGoal(vacation())));
		expect(moved.goals.map((goal) => [goal.name, goal.progressMinor])).toEqual([
			["Vacation", 700000],
			["Emergency fund", 800000],
		]);
		expect(progress(list, vacation())).toBe(700000);
	});

	// AC-F06-18, AC-F06-04
	test("takes all of it, and no more", async () => {
		expect(
			progress(
				(await take(vacation(), out(500000, UNALLOCATED))).list,
				vacation(),
			),
		).toBe(0);
		for (const to of [UNALLOCATED, expense(), toGoal(fund())]) {
			expect(await refusalOf(take(vacation(), out(500001, to)))).toMatchObject(
				{
					code: "validation_failed",
					fields: {
						amountMinor:
							"You can take out at most ₹5,000.00 from Vacation.",
					},
				},
			);
		}
	});

	test("works on a completed Goal, whose completedMinor stays, and on an archived one", async () => {
		const { moved } = await take(completed, out(100000, UNALLOCATED));
		expect(moved.goals[0]).toMatchObject({
			state: "completed",
			completedMinor: 3000000,
			progressMinor: 0,
		});
		expect((await take(archived, out(1, expense()))).created).toBe(true);
	});

	test("a locked Goal gives none and gets none", async () => {
		const options = { limit: 1 };
		for (const run of [
			take(vacation(), out(1, UNALLOCATED), options),
			take(fund(), out(1, toGoal(vacation())), options),
		]) {
			expect(await refusalOf(run)).toMatchObject({
				code: "goal_read_only",
				details: { goalId: vacation(), state: "active", locked: true },
			});
		}
	});

	test("a Goal that is missing, another user's or no UUID is 404", async () => {
		for (const goalId of ["nope", id(), other.goal("vacation")]) {
			expect((await refusalOf(take(goalId, out(1, UNALLOCATED)))).code).toBe(
				"not_found",
			);
		}
	});

	test("the other Goal must be another, exist, and take contributions; else neither row is written", async () => {
		const to = async (goalId: string) => {
			const { code, fields } = await refusalOf(
				take(vacation(), out(1, toGoal(goalId))),
			);
			return { code, fields };
		};
		for (const same of [vacation(), vacation().toUpperCase()]) {
			expect(await to(same)).toEqual({
				code: "validation_failed",
				fields: { "to.goalId": "Choose another Goal." },
			});
		}
		for (const missing of [id(), other.goal("vacation")]) {
			expect(await to(missing)).toEqual({
				code: "parent_missing",
				fields: { "to.goalId": "Choose a Goal." },
			});
		}
		for (const ended of [completed, archived])
			expect((await to(ended)).code).toBe("goal_read_only");
	});

	test("an expense without a payee is refused", async () => {
		const input = out(1, { ...expense(), payee: " " });
		const { fields } = await refusalOf(take(vacation(), input));
		expect(Object.keys(fields)).toEqual(["to.payee"]);
	});

	test("an id someone else has writes neither row", async () => {
		const mine = await goalsOf("goal-move-taken", 1);
		const theirs = await addMoney(
			owner,
			other.userId,
			other.goal("vacation"),
			5,
		);
		const input = out(5, { ...expense(), id: theirs });
		expect((await refusalOf(mine.take(mine.goals[0]!, input))).code).toBe(
			"id_conflict",
		);
		expect(await mine.rows()).toBe(1);
	});
});

// AC-F06-26 is the dialog's; this is AC-F06-20 and BR-F06-26.
describe("share out", () => {
	test("adds to each Goal, in the request's order", async () => {
		const input = share([
			[fund(), 100],
			[vacation(), 2000],
		]);
		const { moved, created, list } = await shareAll(input);
		expect(created).toBe(true);
		expect(
			moved.transactions.map((row) => [
				row.id,
				row.type,
				row.goalId,
				row.amountMinor,
			]),
		).toEqual([
			[input.items[0]!.id, "goal_contribution", fund(), 100],
			[input.items[1]!.id, "goal_contribution", vacation(), 2000],
		]);
		expect(moved.goals.map((goal) => goal.id)).toEqual([vacation(), fund()]);
		expect(progress(list, vacation())).toBe(502000);
		expect(progress(list, fund())).toBe(1000100);
	});

	test("more than is unallocated is allowed", async () => {
		const { list } = await shareAll(share([[vacation(), 99999999]]));
		expect(list.summary.unallocatedAllTimeMinor).toBeLessThan(0);
	});

	test("one Goal that takes none writes nothing, and is named", async () => {
		for (const [goalId, code, options] of [
			[completed, "goal_read_only", {}],
			[archived, "goal_read_only", {}],
			[vacation(), "goal_read_only", { limit: 1 }],
			[id(), "parent_missing", {}],
			[other.goal("vacation"), "parent_missing", {}],
		] as const) {
			const input = share([
				[fund(), 100],
				[goalId, 100],
			]);
			const refused = await refusalOf(shareAll(input, options));
			expect(refused).toMatchObject({ code, details: { goalId } });
			if (code === "parent_missing")
				expect(refused.fields).toEqual({
					"items.1.goalId": "Choose a Goal.",
				});
		}
	});

	test("with two at fault, the first in the request answers", async () => {
		const missing = id();
		const input = share([
			[missing, 1],
			[completed, 1],
		]);
		expect(await refusalOf(shareAll(input))).toMatchObject({
			code: "parent_missing",
			details: { goalId: missing },
		});
	});

	test("no items, 51, or a Goal twice are refused; 50 are not", async () => {
		const mine = await goalsOf("goal-move-fifty", 0);
		const goals: string[] = [];
		for (let n = 0; n < 50; n++)
			goals.push((await addGoal(owner, mine.userId)).id);
		const items = goals.map((goalId): [string, number] => [goalId, 5]);
		const { moved } = await mine.share(share(items));
		expect(moved.transactions).toHaveLength(50);
		const message = async (input: unknown) =>
			(await refusalOf(mine.share(input))).fields;
		expect(await message(share([]))).toEqual({
			items: "Choose at least one Goal.",
		});
		expect(await message(share([...items, [id(), 5]]))).toEqual({
			items: "Choose at most 50 Goals.",
		});
		expect(await message(share([items[0]!, items[0]!]))).toEqual({
			"items.1.goalId": "Each Goal can be used once.",
		});
		expect(await mine.rows()).toBe(50);
	});
});

// BR-F06-44
describe("the shared checks", () => {
	const OLD = {
		occurredAt: "2026-10-22T06:30:00.000Z",
		occurredOn: "2026-10-22",
	};
	const AHEAD = "2026-11-02T06:36:00.000Z";

	test("the currency, before the dates and the Goal", async () => {
		const fields = { ...OLD, currency: "USD" };
		for (const refused of [
			refusalOf(take(id(), out(1, UNALLOCATED, fields))),
			refusalOf(shareAll(share([[id(), 1]], fields))),
		])
			expect((await refused).code).toBe("currency_mismatch");
	});

	test("the entry window, before the Goal", async () => {
		for (const refused of [
			refusalOf(take(id(), out(1, UNALLOCATED, OLD))),
			refusalOf(shareAll(share([[id(), 1]], OLD))),
		]) {
			expect(await refused).toMatchObject({
				code: "date_out_of_window",
				details: { firstOn: "2026-10-23", lastOn: "2026-11-02" },
			});
		}
	});

	test("ids and times ahead, each at its own path", async () => {
		const ahead = { occurredAt: AHEAD };
		const taken = await refusalOf(
			take(
				vacation(),
				out(
					1,
					{ ...expense(), id: uuidV7At(AHEAD) },
					{ ...ahead, withdrawalId: uuidV7At(AHEAD) },
				),
			),
		);
		expect(Object.keys(taken.fields).sort()).toEqual([
			"occurredAt",
			"to.id",
			"withdrawalId",
		]);
		const input = share([
			[vacation(), 1],
			[fund(), 1],
		]);
		input.items[1]!.id = uuidV7At(AHEAD);
		const shared = await refusalOf(shareAll(input));
		expect(Object.keys(shared.fields)).toEqual(["items.1.id"]);
	});

	test("a retry answers the same rows, whatever the limit, the currency and the dates now say", async () => {
		const input = out(500000, expense());
		const ctx = contextWithLimit(golden.userId, 3);
		const { moved, created, was, list } = await take(
			vacation(),
			{ ...input, ...OLD, currency: "USD" },
			{ limit: 1, before: (tx) => takeOut(tx, ctx, vacation(), input) },
		);
		expect(created).toBe(false);
		expect(moved.transactions.map((row) => row.id)).toEqual([
			input.withdrawalId,
			input.to.id,
		]);
		expect(moved.goals.map((goal) => goal.id)).toEqual([vacation()]);
		expect(list).toEqual(was);

		const shared = share([
			[fund(), 100],
			[vacation(), 200],
		]);
		const again = await shareAll(shared, {
			before: (tx) => shareOut(tx, ctx, shared),
		});
		expect(again.created).toBe(false);
		expect(again.moved.transactions).toHaveLength(2);
		expect(again.list).toEqual(again.was);
	});

	test("some ids used, or one on another Goal than named, is id_conflict", async () => {
		const ctx = contextWithLimit(golden.userId, 3);
		const input = out(100, expense());
		const before = (tx: Tx) => takeOut(tx, ctx, vacation(), input);
		const half = { ...input, to: expense() };
		expect((await refusalOf(take(vacation(), half, { before }))).code).toBe(
			"id_conflict",
		);
		expect((await refusalOf(take(fund(), input, { before }))).code).toBe(
			"id_conflict",
		);
		const more = share([
			[vacation(), 100],
			[fund(), 100],
		]);
		more.items[0]!.id = input.withdrawalId;
		expect((await refusalOf(shareAll(more, { before }))).code).toBe(
			"id_conflict",
		);
	});
});

describe("two requests at once", () => {
	// AC-F06-19
	test("two take-outs of more than half leave exactly one", async () => {
		const mine = await goalsOf("goal-move-race", 1);
		const settled = await Promise.allSettled(
			[0, 1].map(() => mine.take(mine.goals[0]!, out(60000, UNALLOCATED))),
		);
		expect(settled.map((each) => each.status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);
		expect(await mine.progress()).toEqual([40000]);
	});

	test("moves between two Goals in opposite directions all finish", async () => {
		const mine = await goalsOf("goal-move-cross", 2);
		const [a, b] = mine.goals as [string, string];
		const moves = Array.from({ length: 8 }, (_, n) =>
			mine.take(n % 2 ? a : b, out(1000, toGoal(n % 2 ? b : a))),
		);
		expect(await Promise.all(moves)).toHaveLength(8);
		expect(await mine.progress()).toEqual([100000, 100000]);
	});

	// AC-F06-31
	test("two copies of one take-out of everything write once, and both succeed", async () => {
		const mine = await goalsOf("goal-move-copies", 1);
		const goalId = mine.goals[0]!;
		const input = out(100000, expense());
		const answers = await holdingGoal(
			owner,
			mine.userId,
			goalId,
			async () => {},
			() => Promise.all([mine.take(goalId, input), mine.take(goalId, input)]),
		);
		expect(answers.map((each) => each.created).sort()).toEqual([false, true]);
		for (const { moved } of answers) expect(moved.transactions).toHaveLength(2);
		expect(await mine.rows()).toBe(3);
	});
});
