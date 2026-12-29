import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import { insertProfile } from "../../../../../seed/load-golden";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { chooseEditableGoals } from "../editable";
import { goalLocks } from "../read";
import {
	addGoal,
	ARCHIVED,
	contextWithLimit,
	holdingLimit,
	refusalOf,
} from "./helpers";

/** `chooseEditableGoals` (BR-F06-13, AC-F06-05) on F06 section 5's `lapsed` account: five active
 * Goals from months 1, 2, 3, 10 and 14, with a limit of 3. */

let owner: Client;
let lapsed: string;
let stranger: string;
const ids: Record<string, string> = {};
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	lapsed = await account("goal-choose", ids);
	const theirs: Record<string, string> = {};
	await account("goal-choose-other", theirs);
	stranger = theirs["m1"]!;
});

afterAll(() => closeOwner(owner, users));

async function account(label: string, into: Record<string, string>) {
	const userId = await createUser(owner, label);
	await insertProfile(owner, userId);
	users.push(userId);
	for (const month of [1, 2, 3, 10, 14]) {
		const createdAt = new Date(Date.UTC(2025, month - 1, 5)).toISOString();
		const goal = await addGoal(owner, userId, {
			name: `m${month}`,
			createdAt,
			updatedAt: createdAt,
		});
		into[`m${month}`] = goal.id;
	}
	into["archived"] = (await addGoal(owner, userId, ARCHIVED)).id;
	return userId;
}

const pick = (...names: string[]) => names.map((name) => ids[name]!);
const locked = (items: { name: string; locked: boolean }[]) =>
	items
		.filter((goal) => goal.locked)
		.map((goal) => goal.name)
		.sort();

const choose = (
	goalIds: unknown,
	{
		limit = 3,
		before,
	}: { limit?: number | null; before?: (tx: Tx) => Promise<unknown> } = {},
) =>
	asUser(lapsed, async (tx) => {
		const ctx = contextWithLimit(lapsed, limit);
		await before?.(tx);
		const list = await chooseEditableGoals(tx, ctx, { goalIds });
		return { list, locks: await goalLocks(tx, ctx) };
	}).then(({ result }) => result);

describe("a choice", () => {
	test("moves the locks, answers the list, and stops the question", async () => {
		const { list, locks } = await choose(pick("m1", "m10", "m14"));
		expect(locked(list.items)).toEqual(["m2", "m3"]);
		expect(
			list.items
				.filter((goal) => goal.keepEditable)
				.map((goal) => goal.name)
				.sort(),
		).toEqual(["m1", "m10", "m14"]);
		expect(list.summary).toMatchObject({ lockedCount: 2, needsChoice: false });
		expect(list.currency).toBe("INR");
		expect(locks).toEqual({ lockedCount: 2, needsChoice: false });
	});

	test("replaces an earlier one, and changes no version or updatedAt", async () => {
		const ctx = contextWithLimit(lapsed, 3);
		const { list } = await choose(pick("m2", "m3", "m14"), {
			before: (tx) =>
				chooseEditableGoals(tx, ctx, { goalIds: pick("m1", "m10", "m14") }),
		});
		expect(locked(list.items)).toEqual(["m1", "m10"]);
		for (const goal of list.items) {
			expect(goal.version).toBe(1);
			if (goal.state === "active") expect(goal.updatedAt).toBe(goal.createdAt);
		}
	});

	test("the same choice again is accepted, and an id in upper case is the same id", async () => {
		const chosen = pick("m1", "m2", "m3");
		const ctx = contextWithLimit(lapsed, 3);
		const { list } = await choose(
			chosen.map((id) => id.toUpperCase()),
			{
				before: (tx) => chooseEditableGoals(tx, ctx, { goalIds: chosen }),
			},
		);
		expect(locked(list.items)).toEqual(["m10", "m14"]);
	});

	test("stores the request clock on the profile, and leaves its version", async () => {
		const own: Record<string, string> = {};
		const userId = await account("goal-choose-commit", own);
		const ctx = contextWithLimit(userId, 3);
		await withUser(ctx, "write", (tx) =>
			chooseEditableGoals(tx, ctx, {
				goalIds: [own["m1"], own["m2"], own["m14"]],
			}),
		);
		const { rows } = await owner.query(
			"SELECT goals_chosen_at, version FROM app.profile WHERE user_id = $1",
			[userId],
		);
		expect(rows).toEqual([
			{ goals_chosen_at: new Date(GOLDEN_NOW), version: 1 },
		]);
	});
});

describe("what is refused", () => {
	test.each<[string, () => string[]]>([
		["2 ids", () => pick("m1", "m2")],
		["4 ids", () => pick("m1", "m2", "m3", "m10")],
		["none", () => []],
		["3 with one repeated", () => pick("m1", "m2", "m2")],
		["an archived Goal", () => pick("m1", "m2", "archived")],
		["an unknown id", () => [...pick("m1", "m2"), uuidV7At(GOLDEN_NOW)]],
		["another user's Goal", () => [...pick("m1", "m2"), stranger]],
	])("%s: choose exactly 3", async (_label, chosen) => {
		expect(await refusalOf(choose(chosen()))).toMatchObject({
			code: "validation_failed",
			fields: { goalIds: "Choose exactly 3 Goals." },
		});
	});

	test("a choice with no locks: Premium, or Goals that fit", async () => {
		for (const limit of [null, 5]) {
			expect(
				(await refusalOf(choose(pick("m1", "m2", "m3"), { limit }))).fields,
			).toEqual({
				goalIds: "Every Goal is editable, so there's nothing to choose.",
			});
		}
	});

	test("a body that is not a list of ids", async () => {
		for (const goalIds of [undefined, "x", ["nope"], [1]])
			expect((await refusalOf(choose(goalIds))).code).toBe(
				"validation_failed",
			);
	});

	test("a refusal keeps the time of the last choice", async () => {
		const ctx = contextWithLimit(lapsed, 3);
		await refusalOf(
			withUser(ctx, "write", (tx) =>
				chooseEditableGoals(tx, ctx, { goalIds: pick("m1") }),
			),
		);
		const { rows } = await owner.query(
			"SELECT goals_chosen_at FROM app.profile WHERE user_id = $1",
			[lapsed],
		);
		expect(rows).toEqual([{ goals_chosen_at: null }]);
	});

	test("a user with no profile", async () => {
		const userId = await createUser(owner, "goal-choose-none");
		users.push(userId);
		const ctx = contextWithLimit(userId, 3);
		const run = asUser(userId, (tx) =>
			chooseEditableGoals(tx, ctx, { goalIds: [] }),
		);
		expect((await refusalOf(run)).code).toBe("profile_required");
	});
});

// SRV-7: a create or a reopen that holds the limit lock is counted, not missed.
test("a choice waits for the limit lock", async () => {
	const ids: Record<string, string> = {};
	const userId = await account("goal-choose-waits", ids);
	const ctx = contextWithLimit(userId, 3);
	const goalIds = [ids["m1"], ids["m10"], ids["m14"]];
	const list = await holdingLimit(owner, userId, 1, () =>
		withUser(ctx, "write", (tx) => chooseEditableGoals(tx, ctx, { goalIds })),
	);
	expect(locked(list.items)).toEqual(["m2", "m3"]);
});
