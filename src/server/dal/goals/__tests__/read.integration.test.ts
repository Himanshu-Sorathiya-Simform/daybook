import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_GOALS } from "../../../../../seed/golden";
import {
	insertProfile,
	loadGolden,
	type LoadedGolden,
} from "../../../../../seed/load-golden";
import type { GoalRecord } from "@/lib/goals/model";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import {
	addExpense,
	asUser,
	goldenContext,
	uuidV7At,
} from "../../transactions/__tests__/helpers";
import { goalLocks, goalProgress, listGoals } from "../read";
import { addGoal, addMoney, ARCHIVED, COMPLETED, contextWithLimit } from "./helpers";

/** `listGoals`, `goalProgress` and `goalLocks` (F06 section 11, BR-F06-15, BR-F06-35, BR-F06-36)
 * through the runtime role and RLS, on 2 November. Expected figures are copied from F06 section 5
 * and docs/03-golden-dataset.md. */

let owner: Client;
let golden: LoadedGolden;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-read"));
	// A second golden user: had RLS failed, every golden figure here would double.
	const other = await loadGolden(
		owner,
		await createUser(owner, "goal-read-other"),
	);
	users.push(golden.userId, other.userId);
});

afterAll(() => closeOwner(owner, users));

/** A user with a profile and nothing else. */
async function blankUser(label: string): Promise<string> {
	const id = await createUser(owner, label);
	await insertProfile(owner, id);
	users.push(id);
	return id;
}

const list = (userId: string, limit: number | null = 3) =>
	asUser(userId, (tx) => listGoals(tx, contextWithLimit(userId, limit)));
const locks = (userId: string, limit: number | null = 3) =>
	asUser(userId, (tx) => goalLocks(tx, contextWithLimit(userId, limit)));
const asOf = (userId: string, day: string) =>
	asUser(userId, (tx) => goalProgress(tx, goldenContext(userId), { asOf: day }));

const choseAt = (userId: string, at: string | null) =>
	owner.query("UPDATE app.profile SET goals_chosen_at = $2 WHERE user_id = $1", [
		userId,
		at,
	]);

/** Five active Goals created in months 1, 2, 3, 10 and 14, as F06 section 5's `lapsed` account. */
async function lapsedUser(label: string, picked: number[] = []) {
	const userId = await blankUser(label);
	const ids: Record<number, string> = {};
	for (const month of [1, 2, 3, 10, 14]) {
		const createdAt = new Date(Date.UTC(2025, month - 1, 5)).toISOString();
		const goal = await addGoal(owner, userId, {
			name: `Month ${month}`,
			targetDate: null,
			keepEditable: picked.includes(month),
			createdAt,
			updatedAt: createdAt,
		});
		ids[month] = goal.id;
	}
	return { userId, ids };
}

const lockedNames = (items: { name: string; locked: boolean }[]) =>
	items
		.filter((item) => item.locked)
		.map((item) => item.name)
		.sort();

// AC-F06-01, AC-F06-27
describe("golden", () => {
	const VACATION = {
		...GOLDEN_GOALS.vacation,
		progressMinor: 500000,
		percentTenths: 167,
		remainingMinor: 2500000,
		requiredMonthlyMinor: 625000,
		requiredStatus: "monthly",
		paceMinor: 250000,
		projectedMonth: "2027-09",
		startNowMinor: 500000,
		paceStatus: "behind",
		addedThisMonthMinor: 0,
		locked: false,
		lastAddedOn: "2026-10-15",
		transactionCount: 3,
	};
	const EMERGENCY_FUND = {
		...GOLDEN_GOALS.emergencyFund,
		progressMinor: 1000000,
		percentTenths: 100,
		remainingMinor: 9000000,
		requiredMonthlyMinor: null,
		requiredStatus: "none",
		paceMinor: 500000,
		projectedMonth: "2028-05",
		startNowMinor: null,
		paceStatus: "noDate",
		addedThisMonthMinor: 0,
		locked: false,
		transactionCount: 2,
	};
	const items = () => [
		{ ...VACATION, id: golden.goal("vacation") },
		{
			...EMERGENCY_FUND,
			id: golden.goal("emergencyFund"),
			lastAddedOn: "2026-10-02",
		},
	];

	test("every figure of both Goals, in order, and the whole summary, in 2 statements", async () => {
		const { result, statements } = await list(golden.userId);
		expect(result).toEqual({
			items: items(),
			summary: {
				activeCount: 2,
				limit: 3,
				lockedCount: 0,
				needsChoice: false,
				savedMinor: 1500000,
				unallocatedAllTimeMinor: 8936300,
				netSavingsAllTimeMinor: 10436300,
				toGoals: { thisMonthMinor: 0, lastMonthMinor: 700000 },
				keptMonthlyMinor: 6139150,
				spentMonthlyMinor: 2960850,
			},
			currency: "INR",
		});
		expect(statements).toBe(2);
	});

	test("goalProgress answers the same items, in one statement", async () => {
		const { result, statements } = await asUser(golden.userId, (tx) =>
			goalProgress(tx, goldenContext(golden.userId)),
		);
		expect(result).toEqual(items());
		expect(statements).toBe(1);
	});

	test("what is saved in Goals is the progress of every Goal together", async () => {
		const { result } = await list(golden.userId);
		const sum = result.items.reduce(
			(total, item) => total + item.progressMinor,
			0,
		);
		expect(result.summary.savedMinor).toBe(sum);
	});

	// golden: "Goals at 31 October".
	test("as of 31 October: the report's progress, with no figure about the current month", async () => {
		const { result, statements } = await asOf(golden.userId, "2026-10-31");
		expect(result).toEqual([
			{
				...GOLDEN_GOALS.vacation,
				id: golden.goal("vacation"),
				progressMinor: 500000,
				percentTenths: 167,
				remainingMinor: 2500000,
				locked: false,
				lastAddedOn: "2026-10-15",
				transactionCount: 3,
			},
			{
				...GOLDEN_GOALS.emergencyFund,
				id: golden.goal("emergencyFund"),
				progressMinor: 1000000,
				percentTenths: 100,
				remainingMinor: 9000000,
				locked: false,
				lastAddedOn: "2026-10-02",
				transactionCount: 2,
			},
		]);
		expect(statements).toBe(1);
	});

	// golden: 5,000.00 to Emergency fund and 3,000.00 to Vacation in September.
	test("as of 30 September: September's money alone", async () => {
		const { result } = await asOf(golden.userId, "2026-09-30");
		expect(
			result.map((goal) => [
				goal.name,
				goal.progressMinor,
				goal.transactionCount,
			]),
		).toEqual([
			["Vacation", 300000, 1],
			["Emergency fund", 500000, 1],
		]);
	});

	test("as of a day before any money: 0, never added to, and still listed", async () => {
		const { result } = await asOf(golden.userId, "2026-08-31");
		expect(result).toHaveLength(2);
		for (const goal of result) {
			expect(goal).toMatchObject({
				progressMinor: 0,
				percentTenths: 0,
				remainingMinor: goal.targetMinor,
				lastAddedOn: null,
				transactionCount: 0,
			});
		}
	});
});

// AC-F06-24
describe("an account with little in it", () => {
	const NOTHING = {
		activeCount: 0,
		limit: 3,
		lockedCount: 0,
		needsChoice: false,
		savedMinor: 0,
		unallocatedAllTimeMinor: 0,
		netSavingsAllTimeMinor: 0,
		toGoals: { thisMonthMinor: 0, lastMonthMinor: 0 },
		keptMonthlyMinor: null,
		spentMonthlyMinor: null,
	};

	test("no Goals and no Transactions: an empty list, zeros and null averages", async () => {
		const { result, statements } = await list(await blankUser("goal-read-none"));
		expect(result).toEqual({ items: [], summary: NOTHING, currency: "INR" });
		expect(statements).toBe(2);
	});

	test("a Goal with no money", async () => {
		const userId = await blankUser("goal-read-bare");
		const goal = await addGoal(owner, userId);
		const { result } = await list(userId);
		expect(result.items).toEqual([
			{
				...goal,
				progressMinor: 0,
				percentTenths: 0,
				remainingMinor: 3000000,
				requiredMonthlyMinor: 750000,
				requiredStatus: "monthly",
				paceMinor: 0,
				projectedMonth: null,
				startNowMinor: 600000,
				paceStatus: "behind",
				addedThisMonthMinor: 0,
				locked: false,
				lastAddedOn: null,
				transactionCount: 0,
			},
		]);
		expect(result.summary).toEqual({ ...NOTHING, activeCount: 1 });
	});

	test("a first Transaction this month: figures, and null averages", async () => {
		const userId = await blankUser("goal-read-new");
		const goal = await addGoal(owner, userId);
		await addMoney(owner, userId, goal.id, 5000);
		expect((await list(userId)).result.summary).toEqual({
			...NOTHING,
			activeCount: 1,
			savedMinor: 5000,
			unallocatedAllTimeMinor: -5000,
			toGoals: { thisMonthMinor: 5000, lastMonthMinor: 0 },
		});
	});

	test("an empty month between two others counts, and older months do not", async () => {
		const userId = await blankUser("goal-read-gap");
		const { result } = await asUser(userId, async (tx) => {
			const add = (occurredOn: string, amountMinor: number) =>
				addExpense(tx, userId, { payee: "A", occurredOn, amountMinor });
			await add("2026-07-31", 70000);
			await add("2026-08-01", 100);
			await add("2026-10-31", 200);
			await add("2026-11-01", 90000);
			return listGoals(tx, goldenContext(userId));
		});
		expect(result.summary).toMatchObject({
			spentMonthlyMinor: 100,
			keptMonthlyMinor: -100,
			netSavingsAllTimeMinor: -160300,
		});
	});
});

describe("a Goal's money", () => {
	test("each month's edge falls in its own month, and all of it in the progress", async () => {
		const userId = await blankUser("goal-read-edges");
		const goal = await addGoal(owner, userId, {
			createdAt: "2025-01-01T06:30:00.000Z",
		});
		const add = (on: string, amount: number) =>
			addMoney(owner, userId, goal.id, amount, { on });
		await add("2026-07-31", 600000);
		await add("2026-08-01", 3);
		await add("2026-08-31", 30);
		await add("2026-09-01", 300);
		await add("2026-10-31", 3000);
		await add("2026-11-01", 7);
		await add("2026-11-02", -2);
		const { result } = await list(userId);
		expect(result.items[0]).toMatchObject({
			progressMinor: 603338,
			paceMinor: 1111,
			addedThisMonthMinor: 5,
			lastAddedOn: "2026-11-01",
			transactionCount: 7,
		});
	});

	test("lastAddedOn is the last contribution, not a later withdrawal, by date and not entry", async () => {
		const userId = await blankUser("goal-read-last");
		const goal = await addGoal(owner, userId);
		await addMoney(owner, userId, goal.id, 500, { on: "2026-10-20" });
		await addMoney(owner, userId, goal.id, 500, { on: "2026-09-10" });
		await addMoney(owner, userId, goal.id, -100, { on: "2026-11-02" });
		const { result } = await list(userId);
		expect(result.items[0]).toMatchObject({
			lastAddedOn: "2026-10-20",
			progressMinor: 900,
			addedThisMonthMinor: -100,
		});
	});

	test("as of a day: that day counts, the next does not", async () => {
		const userId = await blankUser("goal-read-asof");
		const goal = await addGoal(owner, userId);
		await addMoney(owner, userId, goal.id, 500, { on: "2026-10-31" });
		await addMoney(owner, userId, goal.id, 70, { on: "2026-11-01" });
		const on = async (day: string) =>
			(await asOf(userId, day)).result[0]!.progressMinor;
		expect([
			await on("2026-10-30"),
			await on("2026-10-31"),
			await on("2026-11-01"),
		]).toEqual([0, 500, 570]);
	});

	test("one Goal's money never counts in another", async () => {
		const userId = await blankUser("goal-read-two");
		const a = await addGoal(owner, userId, { name: "A" });
		await addGoal(owner, userId, { name: "B" });
		await addMoney(owner, userId, a.id, 400);
		const { result } = await list(userId);
		expect(
			Object.fromEntries(result.items.map((g) => [g.name, g.progressMinor])),
		).toEqual({ A: 400, B: 0 });
	});

	test("amounts at the largest target pass through exactly", async () => {
		const userId = await blankUser("goal-read-large");
		const goal = await addGoal(owner, userId, { targetMinor: 999999999999 });
		await addMoney(owner, userId, goal.id, 999999999999);
		await addMoney(owner, userId, goal.id, 999999999999);
		const { result } = await list(userId);
		expect(result.items[0]).toMatchObject({
			targetMinor: 999999999999,
			progressMinor: 1999999999998,
			percentTenths: 2000,
			remainingMinor: 0,
			paceStatus: "reached",
		});
		expect(result.summary.savedMinor).toBe(1999999999998);
	});
});

describe("ended Goals", () => {
	test("active, completed, then archived, each whole, and their money still saved", async () => {
		const userId = await blankUser("goal-read-ended");
		const archived = await addGoal(owner, userId, { ...ARCHIVED, name: "Old" });
		const completed = await addGoal(owner, userId, {
			...COMPLETED,
			name: "Done",
		});
		const active = await addGoal(owner, userId, { name: "Now" });
		await addMoney(owner, userId, archived.id, 20);
		await addMoney(owner, userId, completed.id, 300);
		await addMoney(owner, userId, active.id, 4000);
		const { result } = await list(userId);
		expect(result.items.map((goal) => goal.name)).toEqual([
			"Now",
			"Done",
			"Old",
		]);
		expect(result.items[1]).toMatchObject({
			...completed,
			progressMinor: 300,
			paceMinor: null,
			paceStatus: null,
			locked: false,
		});
		expect(result.items[2]).toMatchObject({ ...archived, progressMinor: 20 });
		expect(result.summary).toMatchObject({ activeCount: 1, savedMinor: 4320 });
	});
});

// BR-F06-12, BR-F06-15, AC-F06-05
describe("locks: 5 active Goals with a limit of 3", () => {
	test("no choice made: the two newest lock, and the summary asks", async () => {
		const { userId } = await lapsedUser("goal-read-lapsed");
		const { result, statements } = await list(userId);
		expect(lockedNames(result.items)).toEqual(["Month 10", "Month 14"]);
		expect(result.summary).toMatchObject({
			activeCount: 5,
			limit: 3,
			lockedCount: 2,
			needsChoice: true,
		});
		expect(statements).toBe(2);
		const me = await locks(userId);
		expect(me).toEqual({
			result: { lockedCount: 2, needsChoice: true },
			statements: 1,
		});
	});

	test("a choice of months 1, 10 and 14 locks the other two and asks no more", async () => {
		const { userId } = await lapsedUser("goal-read-picked", [1, 10, 14]);
		await choseAt(userId, "2026-11-01T06:30:00.000Z");
		const { result } = await list(userId);
		expect(lockedNames(result.items)).toEqual(["Month 2", "Month 3"]);
		expect(
			result.items.filter((g) => g.keepEditable).map((g) => g.name),
		).toHaveLength(3);
		expect(result.summary).toMatchObject({ lockedCount: 2, needsChoice: false });
		expect((await locks(userId)).result).toEqual({
			lockedCount: 2,
			needsChoice: false,
		});
	});

	test("archiving the picked month-1 Goal tops up with month 2, so month 3 alone locks", async () => {
		const { userId, ids } = await lapsedUser("goal-read-topup", [1, 10, 14]);
		await owner.query(
			"UPDATE app.goals SET state = 'archived', archived_at = created_at WHERE id = $1",
			[ids[1]],
		);
		expect(lockedNames((await list(userId)).result.items)).toEqual(["Month 3"]);
		expect((await locks(userId)).result?.lockedCount).toBe(1);
	});

	test("no limit locks nothing, and a missing choice asks nothing", async () => {
		const { userId } = await lapsedUser("goal-read-premium");
		const { result } = await list(userId, null);
		expect(lockedNames(result.items)).toEqual([]);
		expect(result.summary).toMatchObject({
			limit: null,
			lockedCount: 0,
			needsChoice: false,
		});
		expect((await locks(userId, null)).result).toEqual({
			lockedCount: 0,
			needsChoice: false,
		});
	});

	test("exactly at the limit locks nothing, and ended Goals take no place", async () => {
		const userId = await blankUser("goal-read-at-limit");
		const fields: Partial<GoalRecord>[] = [{}, {}, {}, COMPLETED, ARCHIVED];
		for (const each of fields) await addGoal(owner, userId, each);
		const { result } = await list(userId);
		expect(result.summary).toMatchObject({ activeCount: 3, lockedCount: 0 });
		expect((await locks(userId)).result?.lockedCount).toBe(0);
	});

	test("Goals created at the same instant lock by id, the same in both reads", async () => {
		const userId = await blankUser("goal-read-tie");
		const ids = [1, 2, 3, 4]
			.map((n) => uuidV7At(new Date(Date.UTC(2026, 9, n))))
			.sort();
		for (const id of [...ids].reverse()) await addGoal(owner, userId, { id });
		const { result } = await list(userId);
		expect(result.items.filter((g) => g.locked).map((g) => g.id)).toEqual([
			ids[3],
		]);
		expect((await locks(userId)).result?.lockedCount).toBe(1);
	});
});

describe("goalLocks", () => {
	test("is null before onboarding, and asks the database nothing", async () => {
		const ctx = { ...goldenContext(golden.userId), profile: null, today: null };
		expect(await asUser(golden.userId, (tx) => goalLocks(tx, ctx))).toEqual({
			result: null,
			statements: 0,
		});
	});

	test("nothing locked with no Goals", async () => {
		const userId = await blankUser("goal-read-locks-none");
		expect((await locks(userId)).result).toEqual({
			lockedCount: 0,
			needsChoice: false,
		});
	});

	test("another user's five Goals lock nothing of mine", async () => {
		await lapsedUser("goal-read-locks-other");
		expect((await locks(golden.userId)).result).toEqual({
			lockedCount: 0,
			needsChoice: false,
		});
	});
});
