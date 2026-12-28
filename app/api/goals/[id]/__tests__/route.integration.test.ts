import { randomUUIDv7 } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import type { GoalWritten } from "@/lib/goals/answers";
import {
	closeOwner,
	connectOwner,
	dataOf,
	errorOf,
	freezeGoldenClock,
	type GoldenSignedIn,
	goldenSignedIn,
	sentTwiceWithOneKey,
} from "@/server/api/__tests__/endpoint";
import { addGoal, addMoney, ARCHIVED } from "@/server/dal/goals/__tests__/helpers";
import {
	changeGoal,
	deleteGoal,
	freshUser,
	newId,
	spentAt,
	stateBody,
	stored,
	takeOutBody,
	UNALLOCATED,
} from "../../__tests__/helpers";

/** `PATCH` and `DELETE /api/goals/[id]` (F06 section 11) through the route wrapper, real sessions
 * and the golden clock. The rules are tested on `changeGoal` and `deleteGoal`; these show each
 * answer, header and message the wrapper gives. A test that writes has a user of its own. */

let owner: Client;
let golden: GoldenSignedIn;
let other: GoldenSignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goal-id");
	other = await goldenSignedIn(owner, users, "goal-id-other");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

const goldenUser = (label: string) => goldenSignedIn(owner, users, label);
const goalOf = async (user: GoldenSignedIn) =>
	(await stored(owner, user.userId)).goals.find(
		(goal) => goal.id === user.goal("vacation"),
	);

describe("PATCH /api/goals/[id]", () => {
	test("an edit answers 200 with the Goal, no Transactions and the currency", async () => {
		const user = await goldenUser("goal-id-edit");
		const { status, body } = await changeGoal(user.goal("vacation"))(
			{ name: "Trip", targetMinor: 4000000, currency: "INR" },
			user,
		);
		expect(status).toBe(200);
		expect(dataOf(body)).toMatchObject({
			goal: {
				name: "Trip",
				targetMinor: 4000000,
				percentTenths: 125,
				version: 2,
			},
			transactions: [],
			currency: "INR",
		});
		expect(await goalOf(user)).toMatchObject({ name: "Trip", version: 2 });
	});

	// AC-F06-30
	test("archive with its money spent answers both rows; sent again it answers the same and writes nothing", async () => {
		const user = await goldenUser("goal-id-archive");
		const send = changeGoal(user.goal("vacation"));
		const input = stateBody("archived", takeOutBody(500000, spentAt("IndiGo")));
		const before = await stored(owner, user.userId);
		const { first, again } = await sentTwiceWithOneKey(send, input, user.cookie);
		expect(first.status).toBe(200);
		const written = dataOf<GoalWritten>(first.body);
		expect(written.goal).toMatchObject({
			state: "archived",
			progressMinor: 0,
			version: 2,
		});
		expect(written.transactions.map((row) => row.type)).toEqual([
			"goal_withdrawal",
			"expense",
		]);
		expect(again).toMatchObject({ status: 200, body: first.body });
		// Another key: the rows it names say it was done.
		const third = await send(input, user);
		expect(third).toMatchObject({ status: 200, body: first.body });
		expect((await stored(owner, user.userId)).transactions).toBe(
			before.transactions + 2,
		);
	});

	// AC-F06-21
	test("money that cannot be written leaves the state as it was", async () => {
		const user = await goldenUser("goal-id-money");
		const before = await stored(owner, user.userId);
		const send = changeGoal(user.goal("vacation"));
		const stale = await send(
			stateBody("archived", takeOutBody(400000, UNALLOCATED)),
			user,
		);
		expect(stale.status).toBe(422);
		expect(errorOf(stale.body)).toMatchObject({
			code: "validation_failed",
			fields: {
				"money.amountMinor":
					"Vacation now has ₹5,000.00 in it. Check the amount and try again.",
			},
			details: { progressMinor: 500000 },
		});
		const taken = await addMoney(
			owner,
			other.userId,
			other.goal("vacation"),
			500,
		);
		const conflict = await send(
			stateBody(
				"archived",
				takeOutBody(500000, UNALLOCATED, { withdrawalId: taken }),
			),
			user,
		);
		expect(conflict.status).toBe(409);
		expect(errorOf(conflict.body).code).toBe("id_conflict");
		expect(await stored(owner, user.userId)).toEqual(before);
	});

	test("complete below the target is 422 goal_not_reached", async () => {
		const { status, body } = await changeGoal(golden.goal("vacation"))(
			stateBody("completed"),
			golden,
		);
		expect(status).toBe(422);
		expect(errorOf(body)).toMatchObject({
			code: "goal_not_reached",
			message: "Vacation is below its target again.",
		});
	});

	// AC-F06-03
	test("reopen with no free place is 403 with the limit", async () => {
		const user = await freshUser(owner, users, "goal-id-reopen");
		const { id } = await addGoal(owner, user.id, ARCHIVED);
		for (let n = 0; n < 3; n++) await addGoal(owner, user.id);
		const { status, body } = await changeGoal(id)(stateBody("active"), user);
		expect(status).toBe(403);
		expect(errorOf(body)).toMatchObject({
			code: "premium_required",
			details: { limit: 3, current: 3 },
		});
	});

	// AC-F06-05
	test("a locked Goal refuses an edit with what to do, and still archives with its money", async () => {
		const user = await freshUser(owner, users, "goal-id-locked");
		for (let n = 0; n < 3; n++) await addGoal(owner, user.id);
		const { id } = await addGoal(owner, user.id, {
			createdAt: "2026-10-01T06:30:00.000Z",
		});
		await addMoney(owner, user.id, id, 1000);
		const edit = await changeGoal(id)({ name: "Trip" }, user);
		expect(edit.status).toBe(422);
		expect(errorOf(edit.body)).toMatchObject({
			code: "goal_read_only",
			message:
				"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
			details: { goalId: id, state: "active", locked: true },
		});
		const archive = await changeGoal(id)(
			stateBody("archived", takeOutBody(1000, UNALLOCATED)),
			user,
		);
		expect(archive.status).toBe(200);
	});

	test("a stale version is 409 with the current Goal and the currency", async () => {
		const { status, body } = await changeGoal(golden.goal("vacation"))(
			{ name: "Trip" },
			{ ...golden, version: "2" },
		);
		expect(status).toBe(409);
		expect(errorOf(body)).toMatchObject({
			code: "version_conflict",
			message: "This Goal was changed on another device.",
			details: {
				current: {
					id: golden.goal("vacation"),
					name: "Vacation",
					version: 1,
					progressMinor: 500000,
					currency: "INR",
				},
			},
		});
	});

	test("two edits of one version at once: one is saved, the other is 409", async () => {
		const user = await goldenUser("goal-id-race");
		const send = changeGoal(user.goal("vacation"));
		const answers = await Promise.all(
			["One", "Two"].map((name) => send({ name }, user)),
		);
		expect(answers.map((each) => each.status).sort()).toEqual([200, 409]);
		expect((await goalOf(user))?.version).toBe(2);
	});
});

describe("DELETE /api/goals/[id]", () => {
	// AC-F06-07
	test("with Transactions it answers 409 with their number, until the body names it", async () => {
		const user = await goldenUser("goal-id-delete");
		const send = deleteGoal(user.goal("vacation"));
		const before = await stored(owner, user.userId);
		for (const input of [{}, { withTransactions: true, count: 2 }]) {
			const { status, body } = await send(input, user);
			expect(status).toBe(409);
			expect(errorOf(body)).toMatchObject({
				code: "has_dependents",
				message:
					"Vacation has 3 Transactions. Archive it to keep them, or delete it with its Transactions.",
				details: { count: 3 },
			});
		}
		expect(await stored(owner, user.userId)).toEqual(before);

		const input = { withTransactions: true, count: 3 };
		const { first, again } = await sentTwiceWithOneKey(send, input, user.cookie);
		expect(first.status).toBe(200);
		expect(dataOf(first.body)).toEqual({ deletedTransactions: 3 });
		expect(again).toMatchObject({ status: 200, body: first.body });
		expect(await stored(owner, user.userId)).toMatchObject({
			goals: [{ name: "Emergency fund" }],
			transactions: before.transactions - 3,
		});
		// The client counts this one as done (D-239).
		expect((await send(input, user)).status).toBe(404);
	});

	test("an empty Goal goes with an empty body", async () => {
		const user = await freshUser(owner, users, "goal-id-empty");
		const { id } = await addGoal(owner, user.id);
		const { status, body } = await deleteGoal(id)({}, user);
		expect(status).toBe(200);
		expect(dataOf(body)).toEqual({ deletedTransactions: 0 });
	});

	test("a stale version is 409 with the current Goal", async () => {
		const { status, body } = await deleteGoal(golden.goal("vacation"))(
			{ withTransactions: true, count: 3 },
			{ ...golden, version: "9" },
		);
		expect(status).toBe(409);
		expect(errorOf(body)).toMatchObject({
			code: "version_conflict",
			details: { current: { name: "Vacation", version: 1 } },
		});
	});
});

describe.each([
	["PATCH", changeGoal, { name: "Mine" }],
	["DELETE", deleteGoal, { withTransactions: true, count: 3 }],
] as const)("%s, whichever the change", (_method, write, input) => {
	test("another user's Goal, an unknown one and an id that is no UUID are 404", async () => {
		const before = await stored(owner, other.userId);
		for (const id of [other.goal("vacation"), newId(), "nope"]) {
			const { status, body } = await write(id)(input, golden);
			expect(status).toBe(404);
			expect(errorOf(body)).toMatchObject({
				code: "not_found",
				message: "This Goal was deleted on another device.",
			});
		}
		expect(await stored(owner, other.userId)).toEqual(before);
	});

	test("no If-Match, or one that is no version, is 400", async () => {
		const send = write(golden.goal("vacation"));
		for (const headers of [
			{ "if-match": null },
			{ "if-match": "*" },
			{ "if-match": '"0"' },
		]) {
			const { status, body } = await send(input, { ...golden, headers });
			expect(status).toBe(400);
			expect(errorOf(body).code).toBe("bad_request");
		}
	});

	test("one key for two Goals is 422 idempotency_key_reused", async () => {
		const user = await freshUser(owner, users, `goal-id-key-${_method}`);
		const [first, second] = [
			await addGoal(owner, user.id),
			await addGoal(owner, user.id),
		];
		const key = randomUUIDv7();
		const body = _method === "PATCH" ? { name: "Mine" } : {};
		expect((await write(first.id)(body, { ...user, key })).status).toBe(200);
		const reused = await write(second.id)(body, { ...user, key });
		expect(reused.status).toBe(422);
		expect(errorOf(reused.body).code).toBe("idempotency_key_reused");
	});
});
