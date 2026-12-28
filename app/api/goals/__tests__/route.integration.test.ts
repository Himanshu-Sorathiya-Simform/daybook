import { randomUUIDv7 } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import type { GoalList, GoalWritten } from "@/lib/goals/answers";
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
import { addGoal } from "@/server/dal/goals/__tests__/helpers";
import {
	changeGoal,
	createGoal,
	freshUser,
	goalBody,
	listGoals,
	openingBody,
	stateBody,
	stored,
} from "./helpers";

/** `GET` and `POST /api/goals` (F06 section 11) through the route wrapper, real sessions and the
 * golden clock. The rules are tested on `listGoals` and `createGoal`; these show each answer the
 * wrapper gives, with the limits the route itself resolves. */

let owner: Client;
let golden: GoldenSignedIn;
let other: GoldenSignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goals-route");
	other = await goldenSignedIn(owner, users, "goals-route-other");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

const fresh = (label: string) => freshUser(owner, users, label);

describe("GET /api/goals", () => {
	// AC-F06-01
	test("answers golden's Goals in order, the summary and the currency", async () => {
		const { status, body } = await listGoals(golden.cookie);
		expect(status).toBe(200);
		const list = dataOf<GoalList>(body);
		expect(Object.keys(list).sort()).toEqual(["currency", "items", "summary"]);
		expect(list).toMatchObject({
			items: [
				{
					id: golden.goal("vacation"),
					name: "Vacation",
					progressMinor: 500000,
					percentTenths: 167,
					requiredMonthlyMinor: 625000,
					projectedMonth: "2027-09",
					paceStatus: "behind",
					locked: false,
				},
				{
					id: golden.goal("emergencyFund"),
					name: "Emergency fund",
					progressMinor: 1000000,
					percentTenths: 100,
					requiredMonthlyMinor: null,
					projectedMonth: "2028-05",
					paceStatus: "noDate",
				},
			],
			summary: {
				activeCount: 2,
				limit: 3,
				lockedCount: 0,
				savedMinor: 1500000,
				unallocatedAllTimeMinor: 8936300,
				netSavingsAllTimeMinor: 10436300,
			},
			currency: "INR",
		});
	});

	test("a user with no Goals gets an empty list and zeros", async () => {
		const user = await fresh("goals-route-empty");
		const { status, body } = await listGoals(user.cookie);
		expect(status).toBe(200);
		expect(dataOf(body)).toMatchObject({
			items: [],
			summary: { activeCount: 0, savedMinor: 0, keptMonthlyMinor: null },
			currency: "INR",
		});
	});

	test("another user's list holds only their own Goals", async () => {
		const { items } = dataOf<GoalList>((await listGoals(other.cookie)).body);
		expect(items.map((goal) => goal.id)).toEqual([
			other.goal("vacation"),
			other.goal("emergencyFund"),
		]);
	});
});

describe("POST /api/goals", () => {
	test("answers 201 with the Goal, its opening amount and the currency, and stores both", async () => {
		const user = await fresh("goals-route-create");
		const input = goalBody({ opening: openingBody(200000) });
		const { status, body } = await createGoal(input, user);
		expect(status).toBe(201);
		const written = dataOf<GoalWritten>(body);
		expect(written).toMatchObject({
			goal: {
				id: input.id,
				name: "New laptop",
				state: "active",
				version: 1,
				progressMinor: 200000,
				percentTenths: 25,
				transactionCount: 1,
				locked: false,
			},
			transactions: [{ type: "goal_contribution", amountMinor: 200000 }],
			currency: "INR",
		});
		expect(await stored(owner, user.id)).toMatchObject({
			goals: [{ id: input.id }],
			transactions: 1,
		});
		// What the create answered is what the list then holds.
		const list = dataOf<GoalList>((await listGoals(user.cookie)).body);
		expect(list.items).toEqual([written.goal]);
	});

	// AC-F06-23
	test("the same id under another key answers 200 with the first Goal, and writes nothing more", async () => {
		const user = await fresh("goals-route-again");
		const input = goalBody({ opening: openingBody(200000) });
		const first = await createGoal(input, user);
		const again = await createGoal({ ...input, name: "Changed" }, user);
		expect(again.status).toBe(200);
		expect(again.body).toEqual(first.body);
		expect((await stored(owner, user.id)).transactions).toBe(1);
	});

	test("the same key and body twice answer the same 201; another body is 422", async () => {
		const user = await fresh("goals-route-replay");
		const { first, again } = await sentTwiceWithOneKey(
			createGoal,
			goalBody(),
			user.cookie,
		);
		expect(first.status).toBe(201);
		expect(again).toMatchObject({ status: 201, body: first.body });

		const key = randomUUIDv7();
		await createGoal(goalBody(), { ...user, key });
		const reused = await createGoal(goalBody(), { ...user, key });
		expect(reused.status).toBe(422);
		expect(errorOf(reused.body).code).toBe("idempotency_key_reused");
		expect((await stored(owner, user.id)).goals).toHaveLength(2);
	});

	// AC-F06-03
	test("a fourth active Goal is 403 with the limit; the same request passes once there is room", async () => {
		const user = await fresh("goals-route-limit");
		const goals = [];
		for (let n = 0; n < 3; n++) goals.push((await addGoal(owner, user.id)).id);
		const input = goalBody();
		const key = randomUUIDv7();
		const refused = await createGoal(input, { ...user, key });
		expect(refused.status).toBe(403);
		expect(errorOf(refused.body)).toMatchObject({
			code: "premium_required",
			message:
				"Free includes 3 active Goals. Complete or archive one, or upgrade for unlimited Goals.",
			details: { capability: "goals.active.max", limit: 3, current: 3 },
		});
		expect((await stored(owner, user.id)).goals).toHaveLength(3);

		const archived = await changeGoal(goals[0]!)(stateBody("archived"), user);
		expect(archived.status).toBe(200);
		// A refusal is not kept with its key, so the queue may send it again as it was.
		expect((await createGoal(input, { ...user, key })).status).toBe(201);
	});

	test("two creates at once for the last place: one is made, the other is 403", async () => {
		const user = await fresh("goals-route-race");
		for (let n = 0; n < 2; n++) await addGoal(owner, user.id);
		const answers = await Promise.all(
			[0, 1].map(() => createGoal(goalBody(), user)),
		);
		expect(answers.map((each) => each.status).sort()).toEqual([201, 403]);
		expect((await stored(owner, user.id)).goals).toHaveLength(3);
	});

	test("one request sent twice at once is made once, and both get it", async () => {
		const user = await fresh("goals-route-double");
		const input = goalBody({ opening: openingBody(100) });
		const key = randomUUIDv7();
		const [first, second] = await Promise.all(
			[0, 1].map(() => createGoal(input, { ...user, key })),
		);
		expect(first).toMatchObject({ status: 201, body: second!.body });
		expect(second?.status).toBe(201);
		expect(await stored(owner, user.id)).toMatchObject({
			goals: [{ id: input.id }],
			transactions: 1,
		});
	});

	test("what the rules refuse: status, code and fields, with nothing stored", async () => {
		const user = await fresh("goals-route-refused");
		const theirs = await addGoal(owner, other.userId, { name: "Theirs" });
		const refusals: [object, number, string, string[]][] = [
			[{ id: theirs.id }, 409, "id_conflict", []],
			[{ currency: "USD" }, 422, "currency_mismatch", []],
			[
				{ name: " ", targetMinor: 0, icon: "nope" },
				422,
				"validation_failed",
				["icon", "name", "targetMinor"],
			],
			// AC-F06-08
			[{ targetDate: "2026-11-02" }, 422, "validation_failed", ["targetDate"]],
			[
				{ opening: openingBody(8000001) },
				422,
				"validation_failed",
				["opening.amountMinor"],
			],
			[
				{
					opening: {
						...openingBody(100),
						occurredAt: "2026-10-22T06:30:00.000Z",
						occurredOn: "2026-10-22",
					},
				},
				422,
				"date_out_of_window",
				["opening.occurredOn"],
			],
		];
		for (const [fields, status, code, paths] of refusals) {
			const answer = await createGoal(goalBody({ ...fields }), user);
			expect([answer.status, errorOf(answer.body).code]).toEqual([
				status,
				code,
			]);
			expect(Object.keys(errorOf(answer.body).fields).sort()).toEqual(paths);
		}
		expect(await stored(owner, user.id)).toEqual({ goals: [], transactions: 0 });
	});
});
