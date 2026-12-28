import type { Client } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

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
import { addGoal, COMPLETED } from "@/server/dal/goals/__tests__/helpers";
import { newId, shareBody, shareOut, stored } from "../../__tests__/helpers";

/** `POST /api/goals/share` (F06 section 11, BR-F06-26) through the route wrapper. The rules are
 * tested on `shareOut`. */

let owner: Client;
let golden: GoldenSignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goal-share");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

// F06 section 5: the suggestions, 5,000.00 each.
test("answers 201 with both Goals and rows; repeated it writes nothing more", async () => {
	const user = await goldenSignedIn(owner, users, "goal-share-both");
	const before = await stored(owner, user.userId);
	const input = shareBody([
		[user.goal("vacation"), 500000],
		[user.goal("emergencyFund"), 500000],
	]);
	const { first, again } = await sentTwiceWithOneKey(shareOut, input, user.cookie);
	expect(first.status).toBe(201);
	expect(dataOf(first.body)).toMatchObject({
		goals: [
			{ name: "Vacation", progressMinor: 1000000, percentTenths: 333 },
			{ name: "Emergency fund", progressMinor: 1500000, percentTenths: 150 },
		],
		transactions: input.items.map(({ id }) => ({
			id,
			type: "goal_contribution",
		})),
		currency: "INR",
	});
	expect(again).toMatchObject({ status: 201, body: first.body });
	expect(await shareOut(input, user)).toMatchObject({
		status: 200,
		body: first.body,
	});
	expect(await stored(owner, user.userId)).toEqual({
		...before,
		transactions: before.transactions + 2,
	});
});

// AC-F06-20
test("one Goal that takes none refuses them all and is named", async () => {
	const { id: completed } = await addGoal(owner, golden.userId, COMPLETED);
	const missing = newId();
	const before = await stored(owner, golden.userId);
	for (const [goalId, error] of [
		[
			completed,
			{
				code: "goal_read_only",
				message: "Vacation is completed. Reopen it to add money.",
				details: { goalId: completed },
			},
		],
		[
			missing,
			{
				code: "parent_missing",
				fields: { "items.2.goalId": "Choose a Goal." },
				details: { goalId: missing },
			},
		],
		[
			golden.goal("vacation"),
			{
				code: "validation_failed",
				fields: { "items.2.goalId": "Each Goal can be used once." },
			},
		],
	] as const) {
		const { status, body } = await shareOut(
			shareBody([
				[golden.goal("vacation"), 100],
				[golden.goal("emergencyFund"), 100],
				[goalId, 100],
			]),
			golden,
		);
		expect(status).toBe(422);
		expect(errorOf(body)).toMatchObject(error);
	}
	expect(await stored(owner, golden.userId)).toEqual(before);
});

test("another currency, or a day outside the entry window, is 422", async () => {
	for (const [fields, code] of [
		[{ currency: "USD" }, "currency_mismatch"],
		[
			{
				occurredAt: "2026-10-22T06:30:00.000Z",
				occurredOn: "2026-10-22",
			},
			"date_out_of_window",
		],
	] as const) {
		const { status, body } = await shareOut(
			shareBody([[golden.goal("vacation"), 100]], fields),
			golden,
		);
		expect([status, errorOf(body).code]).toEqual([422, code]);
	}
});
