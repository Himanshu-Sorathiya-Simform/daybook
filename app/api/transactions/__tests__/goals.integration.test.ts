import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../seed/golden";
import { call } from "@/server/api/__tests__/call";
import {
	closeOwner,
	connectOwner,
	dataOf,
	errorOf,
	freezeGoldenClock,
	goldenSignedIn,
	type GoldenSignedIn,
} from "@/server/api/__tests__/endpoint";
import { addGoal, addMoney, ARCHIVED } from "@/server/dal/goals/__tests__/helpers";
import { uuidV7At } from "@/server/dal/transactions/__tests__/helpers";
import { DELETE, PATCH } from "../[id]/route";
import { POST } from "../route";

/** Goal Transactions through the routes (BR-F03-13, BR-F03-14): the status, the message the
 * dialog shows and the details, with the limits the route itself resolves. The rules are tested
 * on the data access functions. */

const users: string[] = [];
let owner: Client;
let golden: GoldenSignedIn;

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goal-route");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

const post = (fields: Record<string, unknown>, who = golden, key?: string) =>
	call(POST, "/api/transactions", {
		method: "POST",
		cookie: who.cookie,
		body: {
			id: uuidV7At(GOLDEN_NOW),
			type: "goal_contribution",
			amountMinor: 100000,
			currency: "INR",
			occurredAt: "2026-11-02T06:10:00.000Z",
			occurredOn: "2026-11-02",
			createdAt: GOLDEN_NOW,
			goalId: who.goal("vacation"),
			...fields,
		},
		...(key ? { headers: { "idempotency-key": key } } : {}),
	});

const change = (
	method: "PATCH" | "DELETE",
	id: string,
	body: Record<string, unknown> | undefined,
	version = 1,
) =>
	call(method === "PATCH" ? PATCH : DELETE, `/api/transactions/${id}`, {
		method,
		cookie: golden.cookie,
		params: { id },
		headers: { "if-match": `"${version}"` },
		...(body ? { body } : {}),
	});

test("a contribution is added, edited and deleted, naming its Goal", async () => {
	const created = await post({ note: "Bonus" });
	expect(created.status).toBe(201);
	const row = dataOf<{ id: string }>(created.body);
	expect(row).toMatchObject({
		type: "goal_contribution",
		note: "Bonus",
		goal: { id: golden.goal("vacation"), name: "Vacation" },
	});

	const moved = await change("PATCH", row.id, {
		goalId: golden.goal("emergencyFund"),
	});
	expect(moved.status).toBe(200);
	expect(dataOf(moved.body)).toMatchObject({
		version: 2,
		goal: { name: "Emergency fund", icon: "shield", color: "blue" },
	});

	expect((await change("DELETE", row.id, undefined, 2)).status).toBeLessThan(300);
	const { rows } = await owner.query(
		"SELECT 1 FROM app.transactions WHERE id = $1",
		[row.id],
	);
	expect(rows).toHaveLength(0);
});

// AC-F03-10
test("a withdrawal above the progress is 422 on amountMinor, and stores nothing", async () => {
	const id = uuidV7At(GOLDEN_NOW);
	const { status, body } = await post({
		id,
		type: "goal_withdrawal",
		amountMinor: 600000,
	});
	expect(status).toBe(422);
	expect(errorOf(body)).toMatchObject({
		code: "validation_failed",
		fields: { amountMinor: "You can take out at most ₹5,000.00 from Vacation." },
	});
	const { rows } = await owner.query(
		"SELECT 1 FROM app.transactions WHERE id = $1",
		[id],
	);
	expect(rows).toHaveLength(0);
});

test("a sent-again create with its key answers the first answer", async () => {
	const fields = { id: uuidV7At(GOLDEN_NOW), amountMinor: 100 };
	const key = uuidV7At(GOLDEN_NOW);
	const first = await post(fields, golden, key);
	const again = await post(fields, golden, key);
	expect(again.status).toBe(first.status);
	expect(again.body).toEqual(first.body);
});

test("an archived Goal answers goal_read_only with its message and details", async () => {
	const goal = await addGoal(owner, golden.userId, { name: "Bike", ...ARCHIVED });
	const rowId = await addMoney(owner, golden.userId, goal.id, 5000);
	const details = { goalId: goal.id, state: "archived", locked: false };
	const add = await post({ goalId: goal.id });
	expect(add.status).toBe(422);
	expect(errorOf(add.body)).toMatchObject({
		code: "goal_read_only",
		message: "Bike is archived. Reopen it to add money.",
		details,
	});
	for (const answer of [
		await change("PATCH", rowId, { note: "x" }),
		await change("DELETE", rowId, undefined),
	]) {
		expect(answer.status).toBe(422);
		expect(errorOf(answer.body)).toMatchObject({
			code: "goal_read_only",
			message: "Bike is archived, so its Transactions can't be changed.",
			details,
		});
	}
});

// BR-F06-12: the route resolves the Free limit of 3 itself, and the newest Goals lock.
describe("with five active Goals on Free", () => {
	test("the fourth and fifth are locked, and the first three are not", async () => {
		const lapsed = await goldenSignedIn(owner, users, "goal-route-lapsed");
		const [third, fourth, fifth] = await Promise.all(
			[1, 2, 3].map((day) =>
				addGoal(owner, lapsed.userId, {
					name: `Extra ${day}`,
					createdAt: `2026-10-0${day}T06:30:00.000Z`,
					updatedAt: `2026-10-0${day}T06:30:00.000Z`,
				}),
			),
		);
		expect((await post({ goalId: third!.id }, lapsed)).status).toBe(201);
		for (const goal of [fourth!, fifth!]) {
			const { status, body } = await post({ goalId: goal.id }, lapsed);
			expect(status).toBe(422);
			expect(errorOf(body)).toMatchObject({
				code: "goal_read_only",
				message: `${goal.name} is locked. Upgrade, or choose it as one of your 3 editable Goals.`,
				details: { goalId: goal.id, state: "active", locked: true },
			});
		}
	});
});
