import { sql } from "drizzle-orm";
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
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { createGoal } from "../create";
import { listGoals } from "../read";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingLimit,
	refusalOf,
} from "./helpers";

/** `createGoal` (BR-F06-01, BR-F06-02, BR-F06-05, BR-F06-41) through the runtime role and RLS, at
 * the golden clock: 2 November 2026, 12:00 in India. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-create"));
	other = await loadGolden(owner, await createUser(owner, "goal-create-other"));
	users.push(golden.userId, other.userId);
});

afterAll(() => closeOwner(owner, users));

async function blankUser(label: string): Promise<string> {
	const id = await createUser(owner, label);
	await insertProfile(owner, id);
	users.push(id);
	return id;
}

type Fields = Record<string, unknown>;

const body = <F extends Fields>(fields: F = {} as F) => ({
	id: uuidV7At(GOLDEN_NOW),
	name: "New laptop",
	targetMinor: 8000000,
	currency: "INR",
	targetDate: "2027-06-30",
	icon: "laptop",
	color: "purple",
	createdAt: GOLDEN_NOW,
	...fields,
});
const opening = (fields: Fields = {}) => ({
	id: uuidV7At(GOLDEN_NOW),
	amountMinor: 200000,
	occurredAt: GOLDEN_NOW,
	occurredOn: "2026-11-02",
	...fields,
});

type Options = { limit?: number | null; before?: (tx: Tx) => Promise<unknown> };

/** Creates in a transaction that rolls back, and answers the list it leaves. */
const create = async (
	input: unknown,
	{ limit = 3, before }: Options = {},
	userId = golden.userId,
) => {
	const ctx = contextWithLimit(userId, limit);
	const { result } = await asUser(userId, async (tx) => {
		await before?.(tx);
		const answer = await createGoal(tx, ctx, input);
		return { ...answer, list: await listGoals(tx, ctx) };
	});
	return result;
};
const fieldsOf = async (input: unknown, options?: Options) => {
	const { code, fields } = await refusalOf(create(input, options));
	return { code, fields };
};
/** Creates and commits. */
const commit = (userId: string, input: unknown, limit: number | null = 3) => {
	const ctx = contextWithLimit(userId, limit);
	return withUser(ctx, "write", (tx) => createGoal(tx, ctx, input));
};
const countOf = async (table: "goals" | "transactions", userId: string) =>
	(
		await owner.query<{ n: number }>(
			`SELECT count(*)::int AS n FROM app.${table} WHERE user_id = $1`,
			[userId],
		)
	).rows[0]!.n;

describe("a new Goal", () => {
	test("is active and empty, with its figures, and is answered 201", async () => {
		const input = body();
		const { created, written, list } = await create(input);
		expect(created).toBe(true);
		expect(written).toEqual({
			goal: {
				id: input.id,
				name: "New laptop",
				targetMinor: 8000000,
				targetDate: "2027-06-30",
				icon: "laptop",
				color: "purple",
				state: "active",
				completedAt: null,
				completedMinor: null,
				archivedAt: null,
				keepEditable: false,
				demo: false,
				version: 1,
				createdAt: GOLDEN_NOW,
				updatedAt: GOLDEN_NOW,
				progressMinor: 0,
				percentTenths: 0,
				remainingMinor: 8000000,
				requiredMonthlyMinor: 1142858,
				requiredStatus: "monthly",
				paceMinor: null,
				projectedMonth: null,
				startNowMinor: 1000000,
				paceStatus: "early",
				addedThisMonthMinor: 0,
				locked: false,
				lastAddedOn: null,
				transactionCount: 0,
			},
			transactions: [],
			currency: "INR",
		});
		expect(list.summary.activeCount).toBe(3);
	});

	test("keeps the client's createdAt, and stamps updatedAt with the request clock", async () => {
		const createdAt = "2026-10-20T06:30:00.000Z";
		const { written } = await create(body({ createdAt }));
		expect(written.goal).toMatchObject({ createdAt, updatedAt: GOLDEN_NOW });
	});

	test("may have no date, by null or by leaving it out", async () => {
		for (const targetDate of [null, undefined]) {
			const { written } = await create(body({ targetDate }));
			expect(written.goal).toMatchObject({
				targetDate: null,
				requiredStatus: "none",
			});
		}
	});

	test("an id in upper case is the same id", async () => {
		const input = body();
		const { written } = await create({ ...input, id: input.id.toUpperCase() });
		expect(written.goal.id).toBe(input.id);
	});
});

describe("what is refused", () => {
	test("a body that breaks its rules, before anything is read", async () => {
		expect(await fieldsOf({})).toMatchObject({ code: "validation_failed" });
		expect((await fieldsOf(body({ name: "  " }))).fields).toEqual({
			name: "Name your Goal, like Vacation.",
		});
	});

	test("another currency", async () => {
		expect((await fieldsOf(body({ currency: "USD" }))).code).toBe(
			"currency_mismatch",
		);
	});

	// AC-F06-08, D-691: today is 2 November 2026.
	test.each([
		["2026-11-01", "Choose a date after today."],
		["2026-11-02", "Choose a date after today."],
		["2026-11-03", null],
		["2056-11-30", null],
		["2056-12-01", "Choose a date within 30 years."],
	])("a target date of %s: %s", async (targetDate, message) => {
		const input = body({ targetDate });
		if (message === null) expect((await create(input)).created).toBe(true);
		else
			expect(await fieldsOf(input)).toEqual({
				code: "validation_failed",
				fields: { targetDate: message },
			});
	});

	test("an id or a createdAt more than 5 minutes ahead, and not one exactly 5", async () => {
		const at = (seconds: number) =>
			new Date(Date.parse(GOLDEN_NOW) + seconds * 1000).toISOString();
		expect((await create(body({ createdAt: at(300) }))).created).toBe(true);
		expect((await create(body({ id: uuidV7At(at(300)) }))).created).toBe(true);
		const { code, fields } = await fieldsOf(
			body({ id: uuidV7At(at(301)), createdAt: at(301) }),
		);
		expect(code).toBe("validation_failed");
		expect(Object.keys(fields).sort()).toEqual(["createdAt", "id"]);
	});

	test("an id another user's Goal has: 409, and theirs is untouched", async () => {
		// The loader's ids start with random digits, so they can read as made in the future.
		const { id } = await addGoal(owner, other.userId, { name: "Theirs" });
		expect((await refusalOf(create(body({ id })))).code).toBe("id_conflict");
		const { rows } = await owner.query(
			"SELECT name FROM app.goals WHERE id = $1",
			[id],
		);
		expect(rows).toEqual([{ name: "Theirs" }]);
	});
});

// AC-F06-03
describe("the limit", () => {
	const full = async (label: string, count: number) => {
		const userId = await blankUser(label);
		for (let n = 0; n < count; n++) await addGoal(owner, userId);
		return userId;
	};

	test("a third is created; a fourth is 403 with the figures", async () => {
		const userId = await full("goal-create-3", 3);
		expect(await refusalOf(create(body(), {}, userId))).toEqual({
			code: "premium_required",
			message:
				"Free includes 3 active Goals. Complete or archive one, or upgrade for unlimited Goals.",
			fields: {},
			details: { capability: "goals.active.max", limit: 3, current: 3 },
		});
	});

	test("after a lapse it counts all five", async () => {
		const userId = await full("goal-create-5", 5);
		expect((await refusalOf(create(body(), {}, userId))).details).toMatchObject({
			limit: 3,
			current: 5,
		});
	});

	test("ended Goals take no place, and Premium has no limit", async () => {
		const userId = await full("goal-create-ended", 2);
		await addGoal(owner, userId, COMPLETED);
		await addGoal(owner, userId, ARCHIVED);
		expect((await create(body(), {}, userId)).created).toBe(true);
		await addGoal(owner, userId);
		expect((await create(body(), { limit: null }, userId)).created).toBe(true);
	});

	test("the dates are refused before the limit", async () => {
		const userId = await full("goal-create-order", 3);
		const refused = await refusalOf(
			create(body({ targetDate: "2026-11-02" }), {}, userId),
		);
		expect(refused.code).toBe("validation_failed");
	});

	test("two creates at once with 2 active leave exactly 3", async () => {
		const userId = await full("goal-create-race", 2);
		const settled = await holdingLimit(owner, userId, 2, () =>
			Promise.allSettled([commit(userId, body()), commit(userId, body())]),
		);
		expect(settled.map((each) => each.status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);
		expect(await countOf("goals", userId)).toBe(3);
	});

	// AC-F06-31
	test("two copies of one create at once with 2 active: written once, and both succeed", async () => {
		const userId = await full("goal-create-copies", 2);
		const input = body({ opening: opening() });
		const answers = await holdingLimit(owner, userId, 2, () =>
			Promise.all([commit(userId, input), commit(userId, input)]),
		);
		expect(answers.map((each) => each.created).sort()).toEqual([false, true]);
		for (const { written } of answers) {
			expect(written.goal.progressMinor).toBe(200000);
			expect(written.transactions.map((row) => row.id)).toEqual([
				input.opening.id,
			]);
		}
		expect(await countOf("goals", userId)).toBe(3);
		expect(await countOf("transactions", userId)).toBe(1);
	});
});

// AC-F06-23
describe("an opening amount", () => {
	test("is this Goal's first contribution, recorded with it", async () => {
		const first = opening();
		const { written, list } = await create(body({ opening: first }));
		expect(written.goal).toMatchObject({
			progressMinor: 200000,
			percentTenths: 25,
			addedThisMonthMinor: 200000,
			lastAddedOn: "2026-11-02",
			transactionCount: 1,
			version: 1,
		});
		expect(written.transactions).toEqual([
			expect.objectContaining({
				id: first.id,
				type: "goal_contribution",
				amountMinor: 200000,
				occurredOn: "2026-11-02",
				createdAt: GOLDEN_NOW,
				goalId: written.goal.id,
				goal: {
					id: written.goal.id,
					name: "New laptop",
					icon: "laptop",
					color: "purple",
				},
				source: "manual",
				demo: false,
				category: null,
				payee: null,
				note: null,
			}),
		]);
		// golden: 89,363.00 unallocated, less 2,000.00.
		expect(list.summary.unallocatedAllTimeMinor).toBe(8736300);
	});

	test("may be the whole target, and no more", async () => {
		const whole = body({ opening: opening({ amountMinor: 8000000 }) });
		expect((await create(whole)).written.goal.requiredStatus).toBe("reached");
		const over = body({ opening: opening({ amountMinor: 8000001 }) });
		expect(await fieldsOf(over)).toEqual({
			code: "validation_failed",
			fields: { "opening.amountMinor": "Enter no more than the target." },
		});
	});

	test("its date lies in the window of the Goal's createdAt", async () => {
		const on = (day: string, createdAt = GOLDEN_NOW) =>
			body({
				createdAt,
				opening: opening({
					occurredAt: `${day}T06:30:00.000Z`,
					occurredOn: day,
				}),
			});
		expect((await create(on("2026-10-23"))).created).toBe(true);
		const refused = await refusalOf(create(on("2026-10-22")));
		expect(refused).toMatchObject({
			code: "date_out_of_window",
			details: { firstOn: "2026-10-23", lastOn: "2026-11-02" },
		});
		expect(Object.keys(refused.fields)).toEqual(["opening.occurredOn"]);
		const earlier = on("2026-10-22", "2026-10-25T06:30:00.000Z");
		expect((await create(earlier)).created).toBe(true);
	});

	test("an id or a time ahead is named inside opening", async () => {
		const ahead = "2026-11-02T06:36:00.000Z";
		const { code, fields } = await fieldsOf(
			body({ opening: opening({ id: uuidV7At(ahead), occurredAt: ahead }) }),
		);
		expect(code).toBe("validation_failed");
		expect(Object.keys(fields).sort()).toEqual([
			"opening.id",
			"opening.occurredAt",
		]);
	});

	test("an id already in use, mine or another's, writes no Goal", async () => {
		const userId = await blankUser("goal-create-opening-id");
		const mine = await addGoal(owner, userId);
		const row = await addMoney(owner, userId, mine.id, 500);
		const theirs = await addMoney(
			owner,
			other.userId,
			other.goal("vacation"),
			500,
		);
		for (const id of [row, theirs]) {
			const input = body({ opening: opening({ id }) });
			const refused = await refusalOf(commit(userId, input));
			expect(refused.code).toBe("id_conflict");
		}
		expect(await countOf("goals", userId)).toBe(1);
		expect(await countOf("transactions", userId)).toBe(1);
	});
});

// API-5, D-493
describe("the same id again", () => {
	test("whose opening amount was deleted since answers the Goal and no Transaction", async () => {
		const input = body({ opening: opening() });
		const ctx = contextWithLimit(golden.userId, 3);
		const { result } = await asUser(golden.userId, async (tx) => {
			await createGoal(tx, ctx, input);
			await tx.execute(
				sql`DELETE FROM app.transactions WHERE id = ${input.opening.id}`,
			);
			return createGoal(tx, ctx, input);
		});
		expect(result).toMatchObject({
			created: false,
			written: { goal: { id: input.id, progressMinor: 0 }, transactions: [] },
		});
	});

	test("without an opening amount answers the Goal and no Transaction, both times", async () => {
		const input = body();
		const ctx = contextWithLimit(golden.userId, 3);
		const { result } = await asUser(golden.userId, async (tx) => [
			await createGoal(tx, ctx, input),
			await createGoal(tx, ctx, input),
		]);
		expect(result).toMatchObject([
			{ created: true, written: { goal: { id: input.id }, transactions: [] } },
			{
				created: false,
				written: { goal: { id: input.id }, transactions: [] },
			},
		]);
	});

	test("answers the Goal as it is, whatever the body, the limit and the currency now say", async () => {
		const id = golden.goal("vacation");
		const { created, written } = await create(
			body({
				id,
				name: "Other",
				currency: "USD",
				targetDate: "2020-01-01",
				createdAt: "2030-01-01T00:00:00.000Z",
				opening: opening(),
			}),
			{ limit: 1 },
		);
		expect(created).toBe(false);
		expect(written).toMatchObject({
			goal: { id, name: "Vacation", progressMinor: 500000, version: 1 },
			transactions: [],
			currency: "INR",
		});
	});

	test("with its opening amount: one contribution in all, answered both times", async () => {
		const input = body({ opening: opening() });
		const { created, written } = await create(input, {
			before: (tx) =>
				createGoal(tx, contextWithLimit(golden.userId, 3), input),
		});
		expect(created).toBe(false);
		expect(written.goal.transactionCount).toBe(1);
		expect(written.transactions.map((row) => row.id)).toEqual([
			input.opening.id,
		]);
	});

	test("an opening id that is on another Goal is not answered as this one's", async () => {
		const { written } = await create(
			body({
				id: golden.goal("vacation"),
				opening: opening({ id: golden.id(3) }),
			}),
		);
		expect(written.transactions).toEqual([]);
	});
});
