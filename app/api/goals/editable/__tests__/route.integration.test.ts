import type { Client } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import type { GoalList } from "@/lib/goals/answers";
import {
	closeOwner,
	connectOwner,
	dataOf,
	errorOf,
	freezeGoldenClock,
	sentTwiceWithOneKey,
	type SignedIn,
} from "@/server/api/__tests__/endpoint";
import { addGoal } from "@/server/dal/goals/__tests__/helpers";
import {
	changeGoal,
	chooseGoals,
	freshUser,
	listGoals,
	stored,
	takeOut,
	takeOutBody,
	UNALLOCATED,
} from "../../__tests__/helpers";

/** `PUT /api/goals/editable` (F06 section 11, BR-F06-13, AC-F06-05) through the route wrapper, on
 * F06 section 5's `lapsed` account: five active Goals with Free's limit of 3. The rules are
 * tested on `chooseEditableGoals`. */

let owner: Client;
let lapsed: SignedIn;
const ids: Record<string, string> = {};
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	lapsed = await freshUser(owner, users, "goal-editable");
	for (const month of [1, 2, 3, 10, 14]) {
		const createdAt = new Date(Date.UTC(2025, month - 1, 5)).toISOString();
		const name = `m${month}`;
		const goal = await addGoal(owner, lapsed.id, {
			name,
			createdAt,
			updatedAt: createdAt,
		});
		ids[name] = goal.id;
	}
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

const pick = (...names: string[]) => ({ goalIds: names.map((name) => ids[name]) });
const lockedIn = (body: unknown) =>
	dataOf<GoalList>(body)
		.items.filter((goal) => goal.locked)
		.map((goal) => goal.name)
		.sort();

test("a choice of 2, of 3 with one twice, or of another's Goal is 422, and the locks stay", async () => {
	const before = await stored(owner, lapsed.id);
	const stranger = await freshUser(owner, users, "goal-editable-other");
	const theirs = await addGoal(owner, stranger.id);
	for (const input of [
		pick("m1", "m2"),
		pick("m1", "m2", "m2"),
		{ goalIds: [ids["m1"], ids["m2"], theirs.id] },
	]) {
		const { status, body } = await chooseGoals(input, lapsed);
		expect(status).toBe(422);
		expect(errorOf(body)).toMatchObject({
			code: "validation_failed",
			fields: { goalIds: "Choose exactly 3 Goals." },
		});
	}
	expect(await stored(owner, lapsed.id)).toEqual(before);
	expect(lockedIn((await listGoals(lapsed.cookie)).body)).toEqual(["m10", "m14"]);
});

test("with nothing locked there is nothing to choose", async () => {
	const user = await freshUser(owner, users, "goal-editable-few");
	const { id } = await addGoal(owner, user.id);
	const { status, body } = await chooseGoals({ goalIds: [id] }, user);
	expect(status).toBe(422);
	expect(errorOf(body).fields).toEqual({
		goalIds: "Every Goal is editable, so there's nothing to choose.",
	});
});

test("three Goals move the locks: 200 with the list, no version changed, and every write follows", async () => {
	const { first, again } = await sentTwiceWithOneKey(
		chooseGoals,
		pick("m1", "m10", "m14"),
		lapsed.cookie,
	);
	expect(first.status).toBe(200);
	expect(again).toMatchObject({ status: 200, body: first.body });
	expect(lockedIn(first.body)).toEqual(["m2", "m3"]);
	expect((await listGoals(lapsed.cookie)).body).toEqual(first.body);
	expect(
		dataOf<GoalList>(first.body).items.every((goal) => goal.version === 1),
	).toBe(true);

	const unlocked = await changeGoal(ids["m14"]!)({ name: "m14b" }, lapsed);
	expect(unlocked.status).toBe(200);
	for (const refused of [
		await changeGoal(ids["m2"]!)({ name: "Mine" }, lapsed),
		await takeOut(ids["m2"]!)(takeOutBody(1, UNALLOCATED), lapsed),
	]) {
		expect(refused.status).toBe(422);
		expect(errorOf(refused.body)).toMatchObject({
			code: "goal_read_only",
			details: { goalId: ids["m2"], locked: true },
		});
	}
});
