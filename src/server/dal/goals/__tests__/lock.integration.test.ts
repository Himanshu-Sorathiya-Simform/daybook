import { sql } from "drizzle-orm";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { loadGolden, type LoadedGolden } from "../../../../../seed/load-golden";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import {
	asUser,
	goldenContext,
	uuidV7At,
} from "../../transactions/__tests__/helpers";
import { withUser } from "../../with-user";
import { goalLimit } from "../limit";
import { lockGoalItem, lockGoals } from "../lock";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	refusalOf,
} from "./helpers";

/** `lockGoals` (F06 section 11, BR-F06-12, BR-F03-14) through the runtime role and RLS. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
/** Five active Goals created in months 1, 2, 3, 10 and 14, as F06 section 5's `lapsed` account,
 * one completed and one archived. */
let lapsed: string;
const goals: Record<string, string> = {};
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-lock"));
	other = await loadGolden(owner, await createUser(owner, "goal-lock-other"));
	lapsed = await createUser(owner, "goal-lock-lapsed");
	users.push(golden.userId, other.userId, lapsed);
	for (const month of [1, 2, 3, 10, 14]) {
		const createdAt = new Date(Date.UTC(2025, month - 1, 1)).toISOString();
		const { id } = await addGoal(owner, lapsed, {
			name: `Month ${month}`,
			createdAt,
			updatedAt: createdAt,
		});
		goals[`m${month}`] = id;
	}
	goals["completed"] = (await addGoal(owner, lapsed, COMPLETED)).id;
	goals["archived"] = (await addGoal(owner, lapsed, ARCHIVED)).id;
	await addMoney(owner, lapsed, goals["m14"]!, 700);
	await addMoney(owner, lapsed, goals["completed"]!, 900);
	await addMoney(owner, lapsed, goals["completed"]!, -250);
});

afterAll(() => closeOwner(owner, users));

const lock = (
	userId: string,
	ids: string[],
	{ limit = 3, without }: { limit?: number | null; without?: string } = {},
) =>
	asUser(userId, (tx) =>
		lockGoals(
			tx,
			contextWithLimit(userId, limit),
			ids,
			without === undefined ? {} : { without },
		),
	);

test("the limit is 3 on Free and none on Premium", () => {
	expect(goalLimit(goldenContext(golden.userId))).toBe(3);
	expect(goalLimit(contextWithLimit(golden.userId, null))).toBeNull();
});

describe("what it answers", () => {
	// golden: Goals, 10,000.00 and 5,000.00.
	test("both golden Goals, with their progress, in two statements", async () => {
		const [fund, vacation] = [
			golden.goal("emergencyFund"),
			golden.goal("vacation"),
		];
		const { result, statements } = await lock(golden.userId, [vacation, fund]);
		expect(statements).toBe(2);
		expect(Object.fromEntries(result)).toEqual({
			[fund]: {
				id: fund,
				name: "Emergency fund",
				state: "active",
				demo: false,
				locked: false,
				progressMinor: 1000000,
			},
			[vacation]: {
				id: vacation,
				name: "Vacation",
				state: "active",
				demo: false,
				locked: false,
				progressMinor: 500000,
			},
		});
	});

	test("only the Goals named, though it reads the others for the locks", async () => {
		const { result } = await lock(lapsed, [goals["m14"]!]);
		expect([...result.keys()]).toEqual([goals["m14"]]);
	});

	test("a Goal named twice once", async () => {
		const id = golden.goal("vacation");
		const { result } = await lock(golden.userId, [id, id]);
		expect(result.size).toBe(1);
		expect(result.get(id)?.progressMinor).toBe(500000);
	});

	test("0 for a Goal with no Transactions", async () => {
		const { result } = await lock(lapsed, [goals["m1"]!]);
		expect(result.get(goals["m1"]!)?.progressMinor).toBe(0);
	});

	test("nothing, in one statement, for no Goal, an unknown one or another user's", async () => {
		for (const ids of [[], [uuidV7At(new Date())], [other.goal("vacation")]]) {
			const { result, statements } = await lock(golden.userId, ids);
			expect(result.size).toBe(0);
			expect(statements).toBe(1);
		}
	});

	test("the user's Goal beside another user's: only their own", async () => {
		const own = golden.goal("vacation");
		const { result } = await lock(golden.userId, [other.goal("vacation"), own]);
		expect([...result.keys()]).toEqual([own]);
	});

	// golden #22: 3,000.00 into Vacation; #23: 1,000.00 out.
	test("leaves out the Transaction it is told to", async () => {
		const id = golden.goal("vacation");
		const progress = async (without: string) =>
			(await lock(golden.userId, [id], { without })).result.get(id)
				?.progressMinor;
		expect(await progress(golden.id(22))).toBe(200000);
		expect(await progress(golden.id(23))).toBe(600000);
		// Another Goal's row, and one that is gone, change nothing.
		expect(await progress(golden.id(3))).toBe(500000);
		expect(await progress(uuidV7At(new Date()))).toBe(500000);
	});
});

describe("the locks of a lapse (BR-F06-12, AC-F06-06)", () => {
	const lockedOf = async (limit: number | null) => {
		const { result } = await lock(lapsed, Object.values(goals), { limit });
		return Object.keys(goals).filter((key) => result.get(goals[key]!)?.locked);
	};

	test("the three oldest stay editable; completed and archived ones are never locked", async () => {
		expect(await lockedOf(3)).toEqual(["m10", "m14"]);
	});

	test("Premium, and a limit the Goals fit, lock nothing", async () => {
		expect(await lockedOf(null)).toEqual([]);
		expect(await lockedOf(5)).toEqual([]);
	});

	test("a Goal alone is judged against all the others", async () => {
		const { result } = await lock(lapsed, [goals["m14"]!]);
		expect(result.get(goals["m14"]!)).toMatchObject({
			locked: true,
			progressMinor: 700,
		});
	});

	test("the picked Goals stay editable instead", async () => {
		const { result } = await asUser(lapsed, async (tx) => {
			await tx.execute(
				sql`UPDATE app.goals SET keep_editable = true WHERE id = ${goals["m14"]}::uuid`,
			);
			return lockGoals(tx, contextWithLimit(lapsed, 3), Object.values(goals));
		});
		expect(
			Object.keys(goals).filter((key) => result.get(goals[key]!)?.locked),
		).toEqual(["m3", "m10"]);
	});

	test("reads the state and money of the ended ones", async () => {
		const { result } = await lock(lapsed, [
			goals["completed"]!,
			goals["archived"]!,
		]);
		expect(result.get(goals["completed"]!)).toMatchObject({
			state: "completed",
			progressMinor: 650,
		});
		expect(result.get(goals["archived"]!)).toMatchObject({
			state: "archived",
			progressMinor: 0,
		});
	});
});

describe("lockGoalItem", () => {
	const item = (id: string, others?: string[]) =>
		asUser(lapsed, (tx) =>
			lockGoalItem(tx, contextWithLimit(lapsed, null), id, others),
		);

	test("answers the Goal, and beside it only the others the request names", async () => {
		const [m1, m14, gone] = [goals["m1"]!, goals["m14"]!, uuidV7At(new Date())];
		const { result: alone } = await item(m14);
		expect(alone.goal).toMatchObject({ id: m14, name: "Month 14" });
		expect([...alone.goals.keys()]).toEqual([m14]);
		// One that is missing is left out, for the caller to judge.
		const { result: both } = await item(m14, [m1, gone]);
		expect(both.goal.id).toBe(m14);
		expect([...both.goals.keys()].sort()).toEqual([m1, m14].sort());
		expect(both.goals.get(m1)).toMatchObject({ id: m1, name: "Month 1" });
	});

	test("is 404 for a Goal the user does not have, whatever the others are", async () => {
		for (const id of [uuidV7At(new Date()), golden.goal("vacation")]) {
			expect(await refusalOf(item(id, [goals["m1"]!]))).toMatchObject({
				code: "not_found",
				message: "This Goal was deleted on another device.",
			});
		}
	});

	test("waits for a writer of any Goal it names, and shows what that one left", async () => {
		const user = await createUser(owner, "goal-lock-item");
		users.push(user);
		const { id } = await addGoal(owner, user);
		const { id: other } = await addGoal(owner, user);
		const ctx = contextWithLimit(user, null);
		const { goals: read } = await holdingGoal(
			owner,
			user,
			other,
			(holder) =>
				holder.query("UPDATE app.goals SET name = 'Renamed' WHERE id = $1", [
					other,
				]),
			() => withUser(ctx, "write", (tx) => lockGoalItem(tx, ctx, id, [other])),
		);
		expect(read.get(other)?.name).toBe("Renamed");
	});
});

describe("waiting for another writer", () => {
	test("sees the money and state the writer before it left", async () => {
		const user = await createUser(owner, "goal-lock-wait");
		users.push(user);
		const { id } = await addGoal(owner, user);
		const money = await addMoney(owner, user, id, 5000);
		const result = await holdingGoal(
			owner,
			user,
			id,
			async (holder) => {
				await holder.query(
					"UPDATE app.transactions SET amount_minor = 1200 WHERE id = $1",
					[money],
				);
				await holder.query(
					"UPDATE app.goals SET state = 'archived', archived_at = now() WHERE id = $1",
					[id],
				);
			},
			() =>
				withUser(
					{ user: { id: user, email: "", name: "" } },
					"write",
					(tx) => lockGoals(tx, contextWithLimit(user, 3), [id]),
				),
		);
		expect(result.get(id)).toMatchObject({
			state: "archived",
			progressMinor: 1200,
		});
	});

	// SRV-7: two moves in opposite directions name the same Goals in opposite orders.
	test("many locks of the same two Goals in either order never deadlock", async () => {
		const ids = [golden.goal("emergencyFund"), golden.goal("vacation")];
		const ctx = contextWithLimit(golden.userId, 3);
		const runs = Array.from({ length: 8 }, (_, index) =>
			withUser(ctx, "write", (tx) =>
				lockGoals(tx, ctx, index % 2 ? ids : [...ids].reverse()),
			),
		);
		for (const result of await Promise.all(runs)) expect(result.size).toBe(2);
	});
});
