import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import { insertProfile } from "../../../../../seed/load-golden";
import type { GoalUndone } from "@/lib/goals/answers";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { withUser } from "../../with-user";
import { undoGoalWrite } from "../undo";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingLimit,
	refusalOf,
} from "./helpers";

/** `undoGoalWrite` (BR-F06-32, D-685) where one part of a request differs from what is stored and
 * the rest does not. The actions and their Undo are in undo.integration.test.ts. */

let owner: Client;
let user: string;
const users: string[] = [];
/** Trip holds 100.00 in and 60.00 out, Other 5.00; Done is completed, Old archived with 100.00 in
 * and 60.00 out. */
const goal = { trip: "", other: "", done: "", old: "" };
const row = {
	tripIn: "",
	tripOut: "",
	other: "",
	doneIn: "",
	doneOut: "",
	oldIn: "",
};
const GONE = uuidV7At(GOLDEN_NOW);
const CANNOT = "This change can't be undone any more.";

beforeAll(async () => {
	owner = await connectOwner();
	user = await blankUser("goal-undo-edges");
	const add = async (...args: [Parameters<typeof addGoal>[2]]) =>
		(await addGoal(owner, user, ...args)).id;
	goal.trip = await add({ name: "Trip" });
	goal.other = await add({ name: "Other" });
	goal.done = await add({
		...COMPLETED,
		name: "Done",
		color: "blue",
		version: 2,
	});
	goal.old = await add({ ...ARCHIVED, name: "Old", version: 2 });
	const money = (id: string, amountMinor: number) =>
		addMoney(owner, user, id, amountMinor);
	row.tripIn = await money(goal.trip, 10000);
	row.tripOut = await money(goal.trip, -6000);
	row.other = await money(goal.other, 500);
	row.doneIn = await money(goal.done, 10000);
	row.doneOut = await money(goal.done, -6000);
	row.oldIn = await money(goal.old, 10000);
	await money(goal.old, -6000);
});

afterAll(() => closeOwner(owner, users));

async function blankUser(label: string): Promise<string> {
	const userId = await createUser(owner, label);
	await insertProfile(owner, userId);
	users.push(userId);
	return userId;
}

/** Undoes for the shared user in a transaction that rolls back; `rows` are at version 1 unless
 * given with another. */
const undo = async (
	rows: readonly (string | [id: string, version: number])[],
	of: { id: string; version: number; previous: unknown } | null = null,
): Promise<GoalUndone> => {
	const transactions = rows.map((each) =>
		typeof each === "string" ?
			{ id: each, version: 1 }
		:	{ id: each[0], version: each[1] },
	);
	const { result } = await asUser(user, (tx) =>
		undoGoalWrite(tx, contextWithLimit(user, null), { transactions, goal: of }),
	);
	return result;
};

const ACTIVE = {
	state: "active",
	completedAt: null,
	completedMinor: null,
	archivedAt: null,
};
const EARLIER = "2026-10-30T06:30:00.000Z";

describe("already undone", () => {
	const completed = (fields: Record<string, unknown>) => ({
		id: goal.done,
		version: 1,
		previous: { ...COMPLETED, archivedAt: null, ...fields },
	});

	test("a state is, when its times and amount all match", async () => {
		const { goals, deletedTransactions } = await undo([], completed({}));
		expect(goals[0]).toMatchObject({ id: goal.done, version: 2 });
		expect(deletedTransactions).toBe(0);
	});

	test("the times are compared as instants, however they are written", async () => {
		const { goals } = await undo(
			[],
			completed({ completedAt: GOLDEN_NOW.replace(/\.\d+Z$/, "Z") }),
		);
		expect(goals[0]?.version).toBe(2);
	});

	test("not when only its time or only its amount differs", async () => {
		for (const fields of [{ completedAt: EARLIER }, { completedMinor: 3000001 }])
			expect((await refusalOf(undo([], completed(fields)))).code).toBe(
				"version_conflict",
			);
		const archived = {
			id: goal.old,
			version: 1,
			previous: {
				state: "archived",
				completedAt: null,
				completedMinor: null,
				archivedAt: EARLIER,
			},
		};
		expect((await refusalOf(undo([], archived))).code).toBe("version_conflict");
	});

	test("an edit is not, when one of its values matches and another does not", async () => {
		expect(
			(
				await refusalOf(
					undo([], {
						id: goal.done,
						version: 1,
						previous: { name: "Done", color: "green" },
					}),
				)
			).code,
		).toBe("version_conflict");
	});
});

describe("the rows", () => {
	test("one of two at another version refuses both", async () => {
		expect((await refusalOf(undo([row.tripIn, [row.other, 2]]))).code).toBe(
			"version_conflict",
		);
	});

	test("both ways on an ended Goal: the withdrawal could go, the contribution can't, so neither does", async () => {
		expect(await refusalOf(undo([row.doneIn, row.doneOut]))).toMatchObject({
			code: "goal_read_only",
			message: CANNOT,
			details: { goalId: goal.done, state: "completed", locked: false },
		});
	});

	test("undone with an edit of their Goal, they still may not leave it below zero", async () => {
		expect(
			(
				await refusalOf(
					undo([row.tripIn], {
						id: goal.trip,
						version: 1,
						previous: { name: "Before" },
					}),
				)
			).fields,
		).toEqual({ transactions: CANNOT });
	});

	test("undone with a state of their Goal, they still may not leave it below zero", async () => {
		expect(
			(
				await refusalOf(
					undo([row.oldIn], {
						id: goal.old,
						version: 2,
						previous: ACTIVE,
					}),
				)
			).fields,
		).toEqual({ transactions: CANNOT });
	});

	test("on another Goal than a create that is already gone, they are refused", async () => {
		expect(
			(
				await refusalOf(
					undo([row.other], { id: GONE, version: 1, previous: null }),
				)
			).fields,
		).toEqual({ transactions: CANNOT });
	});
});

test("a target date may come back up to the last day a create takes, and not a day past it", async () => {
	const back = (targetDate: string) =>
		undo([], { id: goal.trip, version: 1, previous: { targetDate } });
	expect((await back("2056-11-30")).goals[0]?.targetDate).toBe("2056-11-30");
	expect((await refusalOf(back("2056-12-01"))).fields).toEqual({
		"goal.previous.targetDate": CANNOT,
	});
});

test("two Undos at once with one place left bring back one Goal", async () => {
	const userId = await blankUser("goal-undo-edges-limit");
	await addGoal(owner, userId);
	await addGoal(owner, userId);
	const ended = [
		(await addGoal(owner, userId, ARCHIVED)).id,
		(await addGoal(owner, userId, ARCHIVED)).id,
	];
	const ctx = contextWithLimit(userId, 3);
	const settled = await holdingLimit(owner, userId, 2, () =>
		Promise.allSettled(
			ended.map((id) =>
				withUser(ctx, "write", (tx) =>
					undoGoalWrite(tx, ctx, {
						transactions: [],
						goal: { id, version: 1, previous: ACTIVE },
					}),
				),
			),
		),
	);
	expect(settled.map((each) => each.status).sort()).toEqual([
		"fulfilled",
		"rejected",
	]);
	const { rows } = await owner.query(
		"SELECT count(*)::int AS n FROM app.goals WHERE user_id = $1 AND state = 'active'",
		[userId],
	);
	expect(rows).toEqual([{ n: 3 }]);
});
