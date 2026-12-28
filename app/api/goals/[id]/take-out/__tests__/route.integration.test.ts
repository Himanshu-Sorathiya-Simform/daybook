import type { Client } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import type { GoalMoneyMoved } from "@/lib/goals/answers";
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
import { addGoal, ARCHIVED } from "@/server/dal/goals/__tests__/helpers";
import {
	intoGoal,
	newId,
	spentAt,
	stored,
	takeOut,
	takeOutBody,
	UNALLOCATED,
} from "../../../__tests__/helpers";

/** `POST /api/goals/[id]/take-out` (F06 section 11, BR-F06-25) through the route wrapper. The
 * rules are tested on `takeOut`. */

let owner: Client;
let golden: GoldenSignedIn;
let other: GoldenSignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await goldenSignedIn(owner, users, "goal-out");
	other = await goldenSignedIn(owner, users, "goal-out-other");
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

// AC-F06-18, F06 section 5: 2,000.00 from Vacation, spent at IndiGo.
test("answers 201 with the Goal and both rows; repeated it writes nothing more", async () => {
	const user = await goldenSignedIn(owner, users, "goal-out-spent");
	const before = await stored(owner, user.userId);
	const send = takeOut(user.goal("vacation"));
	const input = takeOutBody(200000, spentAt("IndiGo"));
	const { first, again } = await sentTwiceWithOneKey(send, input, user.cookie);
	expect(first.status).toBe(201);
	const moved = dataOf<GoalMoneyMoved>(first.body);
	expect(moved).toMatchObject({
		goals: [{ name: "Vacation", progressMinor: 300000, percentTenths: 100 }],
		transactions: [
			{ id: input.withdrawalId, type: "goal_withdrawal" },
			{ id: input.to.id, type: "expense", payee: "IndiGo" },
		],
		currency: "INR",
	});
	// The stored answer keeps its 201; another key finds the rows and answers 200.
	expect(again).toMatchObject({ status: 201, body: first.body });
	const third = await send(input, user);
	expect(third).toMatchObject({ status: 200, body: first.body });
	expect(await stored(owner, user.userId)).toEqual({
		...before,
		transactions: before.transactions + 2,
	});
});

test("into another Goal answers both Goals", async () => {
	const user = await goldenSignedIn(owner, users, "goal-out-move");
	const { status, body } = await takeOut(user.goal("vacation"))(
		takeOutBody(200000, intoGoal(user.goal("emergencyFund"))),
		user,
	);
	expect(status).toBe(201);
	expect(dataOf(body)).toMatchObject({
		goals: [
			{ name: "Vacation", progressMinor: 300000 },
			{ name: "Emergency fund", progressMinor: 1200000 },
		],
	});
});

test("what the rules refuse: status, code and message, with nothing stored", async () => {
	const { id: archived } = await addGoal(owner, golden.userId, ARCHIVED);
	const before = await stored(owner, golden.userId);
	const vacation = golden.goal("vacation");
	const refusals: [string, object, number, object][] = [
		[
			vacation,
			takeOutBody(500001, UNALLOCATED),
			422,
			{
				code: "validation_failed",
				fields: {
					amountMinor: "You can take out at most ₹5,000.00 from Vacation.",
				},
			},
		],
		[
			vacation,
			takeOutBody(1, intoGoal(archived)),
			422,
			{
				code: "goal_read_only",
				message: "Vacation is archived. Reopen it to add money.",
				details: { goalId: archived, state: "archived", locked: false },
			},
		],
		[
			vacation,
			takeOutBody(1, intoGoal(other.goal("vacation"))),
			422,
			{ code: "parent_missing", fields: { "to.goalId": "Choose a Goal." } },
		],
		[
			vacation,
			takeOutBody(1, intoGoal(vacation)),
			422,
			{ fields: { "to.goalId": "Choose another Goal." } },
		],
		[
			vacation,
			takeOutBody(1, UNALLOCATED, { currency: "USD" }),
			422,
			{ code: "currency_mismatch" },
		],
		[
			vacation,
			takeOutBody(1, UNALLOCATED, {
				occurredAt: "2026-10-22T06:30:00.000Z",
				occurredOn: "2026-10-22",
			}),
			422,
			{ code: "date_out_of_window" },
		],
		...[other.goal("vacation"), newId(), "nope"].map(
			(id): [string, object, number, object] => [
				id,
				takeOutBody(1, UNALLOCATED),
				404,
				{ code: "not_found" },
			],
		),
	];
	for (const [id, input, status, error] of refusals) {
		const answer = await takeOut(id)(input, golden);
		expect(answer.status).toBe(status);
		expect(errorOf(answer.body)).toMatchObject(error);
	}
	expect(await stored(owner, golden.userId)).toEqual(before);
});
