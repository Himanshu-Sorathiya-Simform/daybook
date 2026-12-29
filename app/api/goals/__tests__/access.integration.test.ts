import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
	closeOwner,
	connectOwner,
	errorOf,
	expectSessionRefusals,
	freezeGoldenClock,
	type GoldenSignedIn,
	routeUsers,
} from "@/server/api/__tests__/endpoint";
import {
	changeGoal,
	chooseGoals,
	createGoal,
	deleteGoal,
	goalBody,
	listGoals,
	type Send,
	shareBody,
	shareOut,
	spentAt,
	stored,
	takeOut,
	takeOutBody,
	undoWrite,
} from "./helpers";

/** What every Goal endpoint refuses before its own rules (F06 section 11, API-2, API-5): no
 * session, no profile, a body that cannot be read or is no object, and a key used for another
 * body. The origin, media type, size and missing key are in `finance-writes`. */

let owner: Client;
let golden: GoldenSignedIn;
let noProfile: { id: string; cookie: string };
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	({ golden, noProfile } = await routeUsers(owner, users, "goal-access"));
});

afterAll(() => closeOwner(owner, users));

freezeGoldenClock();

const vacation = () => golden.goal("vacation");

/** Each write: how it is sent, and a body its shape accepts. */
const WRITES: [string, () => { send: Send; input: object }][] = [
	["POST /api/goals", () => ({ send: createGoal, input: goalBody() })],
	[
		"PATCH /api/goals/[id]",
		() => ({ send: changeGoal(vacation()), input: { name: "Trip" } }),
	],
	[
		"DELETE /api/goals/[id]",
		() => ({
			send: deleteGoal(vacation()),
			input: { withTransactions: true, count: 3 },
		}),
	],
	[
		"POST /api/goals/[id]/take-out",
		() => ({
			send: takeOut(vacation()),
			input: takeOutBody(100, spentAt("IndiGo")),
		}),
	],
	[
		"POST /api/goals/share",
		() => ({ send: shareOut, input: shareBody([[vacation(), 100]]) }),
	],
	[
		"POST /api/goals/undo",
		() => ({
			send: undoWrite,
			input: {
				transactions: [{ id: golden.id(9), version: 1 }],
				goal: null,
			},
		}),
	],
	[
		"PUT /api/goals/editable",
		() => ({ send: chooseGoals, input: { goalIds: [vacation()] } }),
	],
];

test("GET /api/goals: no session is 401, and no profile 403 profile_required", async () => {
	expect((await listGoals(null)).status).toBe(401);
	const { status, body } = await listGoals(noProfile.cookie);
	expect(status).toBe(403);
	expect(errorOf(body).code).toBe("profile_required");
});

describe.each(WRITES)("%s", (_name, write) => {
	test("no session is 401, no profile 403 profile_required, and nothing changes", async () => {
		const { send, input } = write();
		const before = await stored(owner, golden.userId);
		await expectSessionRefusals(send, input, noProfile.cookie);
		expect(await stored(owner, golden.userId)).toEqual(before);
	});

	test("a body that is not JSON is 400, and one that is no object 422", async () => {
		const { send } = write();
		const { cookie } = golden;
		const broken = await send(null, { cookie, rawBody: "{" });
		expect(broken.status).toBe(400);
		expect(errorOf(broken.body).code).toBe("bad_request");
		for (const rawBody of ["null", "[]", '"text"', "7"]) {
			const { status, body } = await send(null, { cookie, rawBody });
			expect(status).toBe(422);
			expect(errorOf(body).code).toBe("validation_failed");
		}
	});

	test("an unknown field, or a user id, is 422", async () => {
		const { send, input } = write();
		const { status, body } = await send(
			{ ...input, userId: noProfile.id },
			{ cookie: golden.cookie },
		);
		expect(status).toBe(422);
		expect(errorOf(body).code).toBe("validation_failed");
	});
});
