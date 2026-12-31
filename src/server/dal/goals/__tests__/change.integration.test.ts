import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import {
	insertProfile,
	loadGolden,
	type LoadedGolden,
} from "../../../../../seed/load-golden";
import type { GoalList } from "@/lib/goals/answers";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { changeGoal } from "../change";
import { createGoal } from "../create";
import { listGoals } from "../read";
import {
	addGoal,
	addMoney,
	ARCHIVED,
	COMPLETED,
	contextWithLimit,
	holdingGoal,
	holdingLimit,
	refusalOf,
} from "./helpers";

/** `changeGoal` (BR-F06-03, BR-F06-05, BR-F06-07 to BR-F06-11, BR-F06-43, BR-F06-47) through the
 * runtime role and RLS, at the golden clock. Cases roll back unless they need two connections,
 * which use Goals of their own. */

let owner: Client;
let golden: LoadedGolden;
let other: LoadedGolden;
/** A user with one Goal of each kind. `reached` holds its target of 30,000.00. */
let user: string;
const goals: Record<
	"reached" | "short" | "empty" | "completed" | "archived",
	string
> = { reached: "", short: "", empty: "", completed: "", archived: "" };
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	golden = await loadGolden(owner, await createUser(owner, "goal-change"));
	other = await loadGolden(owner, await createUser(owner, "goal-change-other"));
	user = await blankUser("goal-change-kinds");
	users.push(golden.userId, other.userId);
	const add = async (name: string, minor: number, fields = {}) => {
		const { id } = await addGoal(owner, user, { name, ...fields });
		if (minor > 0) await addMoney(owner, user, id, minor);
		return id;
	};
	goals.reached = await add("Laptop", 3000000);
	goals.short = await add("Bike", 200000);
	goals.empty = await add("Camera", 0);
	goals.completed = await add("Sofa", 3000000, COMPLETED);
	goals.archived = await add("Boat", 100000, ARCHIVED);
});

afterAll(() => closeOwner(owner, users));

async function blankUser(label: string): Promise<string> {
	const id = await createUser(owner, label);
	await insertProfile(owner, id);
	users.push(id);
	return id;
}

type Fields = Record<string, unknown>;
type Options = {
	limit?: number | null;
	version?: number;
	before?: (tx: Tx) => Promise<unknown>;
};

/** Changes a Goal in a transaction that rolls back; answers the list before and after too. */
const change = async (
	userId: string,
	id: string,
	input: unknown,
	{ limit = 3, version = 1, before }: Options = {},
) => {
	const ctx = contextWithLimit(userId, limit);
	const { result } = await asUser(userId, async (tx) => {
		await before?.(tx);
		const was = await listGoals(tx, ctx);
		const answer = await changeGoal(tx, ctx, id, version, input);
		return { answer, was, list: await listGoals(tx, ctx) };
	});
	return result;
};
const goalIn = (list: GoalList, id: string) =>
	list.items.find((goal) => goal.id === id)!;
/** Changes a Goal and commits. */
const commit = (
	userId: string,
	id: string,
	input: unknown,
	limit: number | null = 3,
) => {
	const ctx = contextWithLimit(userId, limit);
	return withUser(ctx, "write", (tx) => changeGoal(tx, ctx, id, 1, input));
};

const state = <F extends Fields>(to: string, fields: F = {} as F) => ({
	state: to,
	changedAt: GOLDEN_NOW,
	...fields,
});
const money = (amountMinor: number, to: Fields, fields: Fields = {}) => ({
	kind: "take-out",
	withdrawalId: uuidV7At(GOLDEN_NOW),
	amountMinor,
	currency: "INR",
	occurredAt: GOLDEN_NOW,
	occurredOn: "2026-11-02",
	createdAt: GOLDEN_NOW,
	to,
	...fields,
});
const UNALLOCATED = { kind: "unallocated" };
const expense = () => ({
	kind: "expense",
	id: uuidV7At(GOLDEN_NOW),
	payee: "IndiGo",
	category: "travel",
});
const toGoal = (goalId: string) => ({
	kind: "goal",
	id: uuidV7At(GOLDEN_NOW),
	goalId,
});

const minutesFromNow = (minutes: number) =>
	new Date(Date.parse(GOLDEN_NOW) + minutes * 60_000).toISOString();

describe("an edit", () => {
	const vacation = () => golden.goal("vacation");
	const edit = (input: unknown, options?: Options) =>
		change(golden.userId, vacation(), input, options);

	test("changes every field, once, and recomputes the figures", async () => {
		const { answer } = await edit({
			name: " Trip ",
			targetMinor: 1000000,
			currency: "INR",
			targetDate: "2026-12-31",
			icon: "car",
			color: "pink",
		});
		expect(answer).toMatchObject({
			goal: {
				id: vacation(),
				name: "Trip",
				targetMinor: 1000000,
				targetDate: "2026-12-31",
				icon: "car",
				color: "pink",
				version: 2,
				updatedAt: GOLDEN_NOW,
				createdAt: "2026-09-01T06:30:00.000Z",
				progressMinor: 500000,
				percentTenths: 500,
				requiredMonthlyMinor: 500000,
			},
			transactions: [],
			currency: "INR",
		});
	});

	test.each([
		["name", { name: "Trip" }],
		["targetMinor", { targetMinor: 1, currency: "INR" }],
		["targetDate", { targetDate: null }],
		["icon", { icon: "car" }],
		["color", { color: "pink" }],
	] as const)("%s alone leaves the rest as it was", async (field, input) => {
		const { answer, was } = await edit(input);
		const before = goalIn(was, vacation());
		for (const key of [
			"name",
			"targetMinor",
			"targetDate",
			"icon",
			"color",
		] as const) {
			expect(answer.goal[key]).toBe(
				key === field ? (input as Fields)[field] : before[key],
			);
		}
		expect(answer.goal.version).toBe(2);
	});

	test("a target below the progress is allowed, and reads as reached", async () => {
		const { answer } = await edit({ targetMinor: 400000, currency: "INR" });
		expect(answer.goal).toMatchObject({
			percentTenths: 1250,
			requiredStatus: "reached",
			state: "active",
		});
	});

	// AC-F06-33
	test("with nothing different answers the Goal at its version", async () => {
		const { answer } = await edit({
			name: "Vacation",
			targetMinor: 3000000,
			currency: "INR",
			targetDate: "2027-03-31",
			icon: "plane",
			color: "teal",
		});
		expect(answer.goal).toMatchObject({
			version: 1,
			updatedAt: "2026-09-01T06:30:00.000Z",
		});
	});

	// AC-F06-08
	test("a body that is no edit is refused on its fields", async () => {
		expect(
			await refusalOf(
				change(golden.userId, golden.goal("vacation"), { name: "" }),
			),
		).toMatchObject({
			code: "validation_failed",
			fields: { name: expect.any(String) },
		});
	});

	test("a new target date must be after today and within 30 years", async () => {
		for (const [targetDate, message] of [
			["2026-11-02", "Choose a date after today."],
			["2056-12-01", "Choose a date within 30 years."],
		]) {
			expect((await refusalOf(edit({ targetDate }))).fields).toEqual({
				targetDate: message,
			});
		}
		expect((await edit({ targetDate: "2026-11-03" })).answer.goal.version).toBe(
			2,
		);
	});

	test("a stored date that has passed may be sent unchanged, or removed", async () => {
		const userId = await blankUser("goal-change-passed");
		const { id } = await addGoal(owner, userId, { targetDate: "2026-10-01" });
		const { answer } = await change(userId, id, {
			name: "Late",
			targetDate: "2026-10-01",
		});
		expect(answer.goal).toMatchObject({
			name: "Late",
			targetDate: "2026-10-01",
			requiredStatus: "passed",
		});
		const removed = await change(userId, id, { targetDate: null });
		expect(removed.answer.goal.targetDate).toBeNull();
	});

	test("a completed or archived Goal must be reopened first, even when nothing differs", async () => {
		for (const [id, name, ended] of [
			[goals.completed, "Sofa", "completed"],
			[goals.archived, "Boat", "archived"],
		] as const) {
			for (const input of [{ name: "New" }, { name }]) {
				expect(await refusalOf(change(user, id, input))).toEqual({
					code: "goal_read_only",
					message: `Reopen ${name} to change it.`,
					fields: {},
					details: { goalId: id, state: ended, locked: false },
				});
			}
		}
	});

	test("a locked Goal takes none", async () => {
		expect(await refusalOf(edit({ name: "New" }, { limit: 1 }))).toMatchObject({
			code: "goal_read_only",
			message:
				"Vacation is locked. Upgrade, or choose it as your editable Goal.",
			details: { goalId: vacation(), state: "active", locked: true },
		});
	});

	test("another currency is refused", async () => {
		expect(
			(await refusalOf(edit({ targetMinor: 5, currency: "USD" }))).code,
		).toBe("currency_mismatch");
	});
});

describe("which Goal, and its version", () => {
	test("an id that is not a UUID, an unknown one and another user's are 404", async () => {
		for (const id of ["nope", uuidV7At(GOLDEN_NOW), other.goal("vacation")]) {
			for (const input of [{ name: "New" }, state("archived")]) {
				expect(
					await refusalOf(change(golden.userId, id, input)),
				).toMatchObject({
					code: "not_found",
					message: "This Goal was deleted on another device.",
				});
			}
		}
	});

	test("an id in upper case is the same Goal", async () => {
		const id = golden.goal("vacation").toUpperCase();
		const { answer } = await change(golden.userId, id, state("archived"));
		expect(answer.goal.state).toBe("archived");
		const refused = refusalOf(
			change(
				golden.userId,
				id,
				state("archived", { money: money(500000, toGoal(id)) }),
			),
		);
		expect((await refused).fields).toEqual({
			"money.to.goalId": "Choose another Goal.",
		});
	});

	test("another version is 409 with the Goal as it is", async () => {
		const id = golden.goal("vacation");
		for (const input of [{ name: "New" }, state("archived")]) {
			const refused = await refusalOf(
				change(golden.userId, id, input, { version: 2 }),
			);
			expect(refused).toMatchObject({
				code: "version_conflict",
				message: "This Goal was changed on another device.",
				details: {
					current: {
						id,
						version: 1,
						progressMinor: 500000,
						currency: "INR",
					},
				},
			});
		}
	});
});

// BR-F06-10's table, AC-F06-04, AC-F06-13
describe("state changes", () => {
	test("complete stores the time and what the Goal held", async () => {
		const { answer, list } = await change(
			user,
			goals.reached,
			state("completed"),
		);
		expect(answer.goal).toMatchObject({
			state: "completed",
			completedAt: GOLDEN_NOW,
			completedMinor: 3000000,
			archivedAt: null,
			progressMinor: 3000000,
			version: 2,
			updatedAt: GOLDEN_NOW,
			paceStatus: null,
		});
		expect(answer.transactions).toEqual([]);
		expect(list.summary.activeCount).toBe(2);
	});

	test("complete stores more than the target when it holds more", async () => {
		const userId = await blankUser("goal-change-over");
		const { id } = await addGoal(owner, userId);
		await addMoney(owner, userId, id, 3360000);
		const { answer } = await change(userId, id, state("completed"));
		expect(answer.goal.completedMinor).toBe(3360000);
	});

	test("complete below the target, by 0.01 too, is goal_not_reached", async () => {
		const userId = await blankUser("goal-change-below");
		const { id } = await addGoal(owner, userId);
		await addMoney(owner, userId, id, 2999999);
		expect(await refusalOf(change(userId, id, state("completed")))).toEqual({
			code: "goal_not_reached",
			message: "Vacation is below its target again.",
			fields: {},
			details: {},
		});
	});

	test("archive works on any active Goal, with its money left in", async () => {
		const { answer, was, list } = await change(
			user,
			goals.short,
			state("archived", { money: { kind: "keep" } }),
		);
		expect(answer.goal).toMatchObject({
			state: "archived",
			archivedAt: GOLDEN_NOW,
			completedAt: null,
			completedMinor: null,
			progressMinor: 200000,
			version: 2,
		});
		expect(list.summary.savedMinor).toBe(was.summary.savedMinor);
	});

	test.each(["completed", "archived"] as const)(
		"reopen clears every field of a %s Goal and keeps its money",
		async (from) => {
			const { answer, was } = await change(
				user,
				goals[from],
				state("active"),
				{
					limit: 4,
				},
			);
			expect(answer.goal).toMatchObject({
				state: "active",
				completedAt: null,
				completedMinor: null,
				archivedAt: null,
				version: 2,
				progressMinor: goalIn(was, goals[from]).progressMinor,
			});
		},
	);

	test.each([
		["reached", "active", "Laptop is already active."],
		["completed", "completed", "Sofa is already completed."],
		["completed", "archived", "Reopen Sofa first."],
		["archived", "archived", "Boat is already archived."],
		["archived", "completed", "Reopen Boat first."],
	] as const)("%s to %s is refused", async (from, to, message) => {
		// The limit is free, so nothing but the transition can refuse it.
		const run = change(user, goals[from], state(to), { limit: null });
		expect(await refusalOf(run)).toMatchObject({
			code: "validation_failed",
			fields: { state: message },
		});
	});

	test("a locked Goal can be archived but not completed", async () => {
		// The oldest id of three created together stays editable.
		const locked = [goals.reached, goals.short, goals.empty].sort()[2]!;
		const { answer } = await change(user, locked, state("archived"), {
			limit: 1,
		});
		expect(answer.goal).toMatchObject({ state: "archived", locked: false });
		expect(
			await refusalOf(change(user, locked, state("completed"), { limit: 1 })),
		).toMatchObject({
			code: "goal_read_only",
			details: { goalId: locked, state: "active", locked: true },
		});
	});

	test("an edit's fields beside a state are refused", async () => {
		const run = change(user, goals.short, state("archived", { name: "New" }));
		expect((await refusalOf(run)).fields).toEqual({
			name: "Send a state change on its own.",
		});
	});

	// AC-F06-32
	test.each([
		["now", 0, GOLDEN_NOW],
		["an hour ago", -60, minutesFromNow(-60)],
		["5 minutes ahead", 5, GOLDEN_NOW],
		["before the Goal was made", -80 * 1440, "2026-09-01T06:30:00.000Z"],
	])("changedAt %s is stored within its bounds", async (_label, by, stored) => {
		const { answer } = await change(
			golden.userId,
			golden.goal("vacation"),
			state("archived", { changedAt: minutesFromNow(by) }),
		);
		expect(answer.goal.archivedAt).toBe(stored);
		expect(answer.goal.updatedAt).toBe(GOLDEN_NOW);
	});

	// AC-F06-13
	test("an archive made before an edit that synced first keeps its own time", async () => {
		const id = golden.goal("vacation");
		const ctx = contextWithLimit(golden.userId, 3);
		const { answer } = await change(
			golden.userId,
			id,
			state("archived", { changedAt: minutesFromNow(-60) }),
			{
				version: 2,
				before: (tx) => changeGoal(tx, ctx, id, 1, { name: "Trip" }),
			},
		);
		expect(answer.goal).toMatchObject({
			name: "Trip",
			archivedAt: minutesFromNow(-60),
			updatedAt: GOLDEN_NOW,
			version: 3,
		});
	});

	test.each([
		[-90 * 1440, null],
		[
			-90 * 1440 - 1,
			"This change is too old to apply. Discard it and make it again.",
		],
		[6, "The change time can't be in the future."],
	])("changedAt %i minutes from now: %s", async (by, message) => {
		const run = change(
			user,
			goals.short,
			state("archived", { changedAt: minutesFromNow(by) }),
		);
		if (message === null) expect((await run).answer.goal.version).toBe(2);
		else expect((await refusalOf(run)).fields).toEqual({ changedAt: message });
	});
});

describe("reopen and the limit", () => {
	// AC-F06-03
	test("needs a free place, and has one after an archive", async () => {
		const reopen = (options: Options = {}) =>
			change(user, goals.archived, state("active"), options);
		expect(await refusalOf(reopen())).toMatchObject({
			code: "premium_required",
			details: { capability: "goals.active.max", limit: 3, current: 3 },
		});
		const ctx = contextWithLimit(user, 3);
		const after = await reopen({
			before: (tx) => changeGoal(tx, ctx, goals.empty, 1, state("archived")),
		});
		expect(after.list.summary.activeCount).toBe(3);
	});

	// AC-F06-29
	test("a reopen and a create at once with 2 active leave exactly 3", async () => {
		const userId = await blankUser("goal-change-slot");
		await addGoal(owner, userId);
		await addGoal(owner, userId);
		const { id } = await addGoal(owner, userId, ARCHIVED);
		const ctx = contextWithLimit(userId, 3);
		const settled = await holdingLimit(owner, userId, 2, () =>
			Promise.allSettled<unknown>([
				commit(userId, id, state("active")),
				withUser(ctx, "write", (tx) =>
					createGoal(tx, ctx, {
						id: uuidV7At(GOLDEN_NOW),
						name: "New",
						targetMinor: 100,
						currency: "INR",
						icon: "car",
						color: "blue",
						createdAt: GOLDEN_NOW,
					}),
				),
			]),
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
});

// AC-F06-30, BR-F06-43
describe("the money in a state change", () => {
	// Section 5: "Archive and return 5,000.00", on golden.
	test("golden Vacation archived, its 5,000.00 returned", async () => {
		const id = golden.goal("vacation");
		const taken = money(500000, UNALLOCATED);
		const { answer, list } = await change(
			golden.userId,
			id,
			state("archived", { money: taken }),
		);
		expect(answer.goal).toMatchObject({
			state: "archived",
			progressMinor: 0,
			version: 2,
		});
		expect(answer.transactions).toEqual([
			expect.objectContaining({
				id: taken.withdrawalId,
				type: "goal_withdrawal",
				amountMinor: 500000,
				goalId: id,
				occurredOn: "2026-11-02",
				source: "manual",
				note: null,
			}),
		]);
		expect(list.summary).toMatchObject({
			unallocatedAllTimeMinor: 9436300,
			savedMinor: 1000000,
			toGoals: { thisMonthMinor: -500000, lastMonthMinor: 700000 },
		});
	});

	describe.each(["completed", "archived"] as const)("to %s", (to) => {
		const run = (destination: Fields) =>
			change(
				user,
				goals.reached,
				state(to, { money: money(3000000, destination) }),
			);
		const ended = {
			state: to,
			progressMinor: 0,
			version: 2,
			completedMinor: to === "completed" ? 3000000 : null,
		};

		test("returned: only a withdrawal", async () => {
			const { answer, was, list } = await run(UNALLOCATED);
			expect(answer.goal).toMatchObject(ended);
			expect(answer.transactions).toHaveLength(1);
			expect(
				list.summary.unallocatedAllTimeMinor
					- was.summary.unallocatedAllTimeMinor,
			).toBe(3000000);
			expect(list.summary.netSavingsAllTimeMinor).toBe(
				was.summary.netSavingsAllTimeMinor,
			);
		});

		test("spent: a withdrawal and an expense, and nothing is unallocated by it", async () => {
			const spent = expense();
			const { answer, was, list } = await run(spent);
			expect(answer.goal).toMatchObject(ended);
			expect(answer.transactions).toEqual([
				expect.objectContaining({ type: "goal_withdrawal" }),
				expect.objectContaining({
					id: spent.id,
					type: "expense",
					amountMinor: 3000000,
					payee: "IndiGo",
					category: "travel",
					goalId: null,
					goal: null,
					occurredAt: GOLDEN_NOW,
				}),
			]);
			expect(list.summary.unallocatedAllTimeMinor).toBe(
				was.summary.unallocatedAllTimeMinor,
			);
			expect(list.summary.netSavingsAllTimeMinor).toBe(
				was.summary.netSavingsAllTimeMinor - 3000000,
			);
		});

		test("moved: the other Goal has it, at its own version", async () => {
			const { answer, was, list } = await run(toGoal(goals.short));
			expect(answer.goal).toMatchObject(ended);
			expect(answer.transactions.map((row) => [row.type, row.goalId])).toEqual(
				[
					["goal_withdrawal", goals.reached],
					["goal_contribution", goals.short],
				],
			);
			expect(goalIn(list, goals.short)).toMatchObject({
				progressMinor: 3200000,
				version: 1,
			});
			expect(list.summary.savedMinor).toBe(was.summary.savedMinor);
		});
	});

	test("a locked Goal's money leaves with Archive", async () => {
		const id = golden.goal("vacation");
		const { answer, list } = await change(
			golden.userId,
			id,
			state("archived", {
				money: money(500000, toGoal(golden.goal("emergencyFund"))),
			}),
			{ limit: 1 },
		);
		expect(answer.goal.progressMinor).toBe(0);
		expect(goalIn(list, golden.goal("emergencyFund")).progressMinor).toBe(
			1500000,
		);
	});

	// AC-F06-21
	test.each([499999, 500001])(
		"%i of the 5,000.00 is refused with the real figure",
		async (amount) => {
			const run = change(
				golden.userId,
				golden.goal("vacation"),
				state("archived", { money: money(amount, UNALLOCATED) }),
			);
			expect(await refusalOf(run)).toMatchObject({
				code: "validation_failed",
				fields: {
					"money.amountMinor":
						"Vacation now has ₹5,000.00 in it. Check the amount and try again.",
				},
				details: { progressMinor: 500000 },
			});
		},
	);

	test("a Goal with nothing in it has none to move, and takes keep", async () => {
		const taken = state("archived", { money: money(1, UNALLOCATED) });
		expect(await refusalOf(change(user, goals.empty, taken))).toMatchObject({
			fields: { "money.amountMinor": "There is no money to move." },
			details: { progressMinor: 0 },
		});
		const kept = state("archived", { money: { kind: "keep" } });
		expect((await change(user, goals.empty, kept)).answer.goal.state).toBe(
			"archived",
		);
	});

	test("reopen takes no money, not even keep", async () => {
		const run = change(
			user,
			goals.archived,
			state("active", { money: { kind: "keep" } }),
			{ limit: null },
		);
		expect((await refusalOf(run)).fields).toEqual({
			money: "There is no money to move.",
		});
	});

	test("the other Goal must exist, be mine, and take contributions", async () => {
		const archive = (goalId: string, options?: Options) =>
			refusalOf(
				change(
					user,
					goals.short,
					state("archived", { money: money(200000, toGoal(goalId)) }),
					options,
				),
			);
		for (const id of [uuidV7At(GOLDEN_NOW), other.goal("vacation")]) {
			expect(await archive(id)).toMatchObject({
				code: "parent_missing",
				fields: { "money.to.goalId": "Choose a Goal." },
			});
		}
		for (const id of [goals.completed, goals.archived]) {
			expect(await archive(id)).toMatchObject({
				code: "goal_read_only",
				details: { goalId: id, locked: false },
			});
		}
		const locked = [goals.reached, goals.short, goals.empty]
			.sort()
			.filter((id) => id !== goals.short)[1]!;
		expect(await archive(locked, { limit: 1 })).toMatchObject({
			code: "goal_read_only",
			details: { goalId: locked, locked: true },
		});
		expect(await archive(goals.short)).toMatchObject({
			fields: { "money.to.goalId": "Choose another Goal." },
		});
	});

	test("its dates follow F03's rules, named inside money", async () => {
		const archive = (fields: Fields) =>
			refusalOf(
				change(
					user,
					goals.short,
					state("archived", {
						money: money(200000, expense(), fields),
					}),
				),
			);
		const old = await archive({
			occurredAt: "2026-10-22T06:30:00.000Z",
			occurredOn: "2026-10-22",
		});
		expect(old.code).toBe("date_out_of_window");
		expect(Object.keys(old.fields)).toEqual(["money.occurredOn"]);
		const ahead = minutesFromNow(6);
		const future = await archive({
			withdrawalId: uuidV7At(ahead),
			occurredAt: ahead,
			to: { ...expense(), id: uuidV7At(ahead) },
		});
		expect(Object.keys(future.fields).sort()).toEqual([
			"money.occurredAt",
			"money.to.id",
			"money.withdrawalId",
		]);
		const recorded = await archive({ createdAt: ahead });
		expect(recorded.code).toBe("date_out_of_window");
		expect(Object.keys(recorded.fields)).toEqual(["money.createdAt"]);
	});

	test("a failure in the money leaves the state, the version and every row as they were", async () => {
		const userId = await blankUser("goal-change-rollback");
		const { id } = await addGoal(owner, userId);
		await addMoney(owner, userId, id, 5000);
		// Another user's Transaction id: found only by the insert, after the state is written.
		const theirs = await addMoney(
			owner,
			other.userId,
			other.goal("vacation"),
			500,
		);
		const taken = { ...expense(), id: theirs };
		const input = state("archived", { money: money(5000, taken) });
		expect((await refusalOf(commit(userId, id, input))).code).toBe(
			"id_conflict",
		);
		const { rows } = await owner.query(
			`SELECT state, version, (SELECT count(*)::int FROM app.transactions
			   WHERE user_id = $1) AS rows FROM app.goals WHERE id = $2`,
			[userId, id],
		);
		expect(rows).toEqual([{ state: "active", version: 1, rows: 1 }]);
	});
});

// BR-F06-44, AC-F06-30
describe("a repeated state change", () => {
	const spent = () => state("archived", { money: money(200000, expense()) });

	test("with its money already written answers the Goal and those rows, and writes nothing", async () => {
		const input = spent();
		const ctx = contextWithLimit(user, 3);
		const { answer, was, list } = await change(user, goals.short, input, {
			before: (tx) => changeGoal(tx, ctx, goals.short, 1, input),
		});
		expect(answer.goal).toMatchObject({ state: "archived", version: 2 });
		expect(answer.transactions.map((row) => row.type)).toEqual([
			"goal_withdrawal",
			"expense",
		]);
		expect(list).toEqual(was);
	});

	test.each(
		(["completed", "archived"] as const).flatMap((to) =>
			(["returned", "spent", "moved"] as const).map(
				(how) => [to, how] as const,
			),
		),
	)("to %s with its money %s is answered too", async (to, how) => {
		const destination = {
			returned: () => UNALLOCATED,
			spent: expense,
			moved: () => toGoal(goals.short),
		}[how]();
		const input = state(to, { money: money(3000000, destination) });
		const ctx = contextWithLimit(user, 3);
		const { answer, was, list } = await change(user, goals.reached, input, {
			before: (tx) => changeGoal(tx, ctx, goals.reached, 1, input),
		});
		expect(answer.goal).toMatchObject({ state: to, version: 2 });
		expect(answer.transactions).toHaveLength(how === "returned" ? 1 : 2);
		expect(list).toEqual(was);
	});

	test("with the money kept is a version conflict", async () => {
		const ctx = contextWithLimit(user, 3);
		const input = state("archived");
		const run = change(user, goals.short, input, {
			before: (tx) => changeGoal(tx, ctx, goals.short, 1, input),
		});
		expect((await refusalOf(run)).code).toBe("version_conflict");
	});

	test("with one of its two ids used, or on another Goal, is id_conflict", async () => {
		const ctx = contextWithLimit(user, 3);
		const first = spent();
		const before = (tx: Tx) => changeGoal(tx, ctx, goals.short, 1, first);
		const half = state("archived", {
			money: { ...first.money, to: expense() },
		});
		expect(
			(await refusalOf(change(user, goals.short, half, { before }))).code,
		).toBe("id_conflict");
		const elsewhere = state("completed", { money: first.money });
		expect(
			(await refusalOf(change(user, goals.reached, elsewhere, { before })))
				.code,
		).toBe("id_conflict");
	});

	test("two copies at once write once, and both succeed", async () => {
		const userId = await blankUser("goal-change-copies");
		const { id } = await addGoal(owner, userId);
		await addMoney(owner, userId, id, 5000);
		const input = state("archived", { money: money(5000, expense()) });
		const answers = await holdingGoal(
			owner,
			userId,
			id,
			async () => {},
			() =>
				Promise.all([commit(userId, id, input), commit(userId, id, input)]),
		);
		for (const answer of answers) {
			expect(answer.goal).toMatchObject({ version: 2, progressMinor: 0 });
			expect(answer.transactions).toHaveLength(2);
		}
		const { rows } = await owner.query(
			"SELECT count(*)::int AS n FROM app.transactions WHERE user_id = $1",
			[userId],
		);
		expect(rows).toEqual([{ n: 3 }]);
	});
});

// AC-F06-32: with two failures at once, the earlier check answers.
describe("the order of the checks (BR-F06-47)", () => {
	const unknown = uuidV7At(GOLDEN_NOW);
	const TOO_OLD = "2026-01-01T00:00:00.000Z";
	const code = async (
		id: string,
		input: unknown,
		options: Options = {},
	): Promise<string> => (await refusalOf(change(user, id, input, options))).code;

	test("shape, currency, changedAt, the money's dates, then a missing Goal", async () => {
		expect(await code(unknown, state("nope"))).toBe("validation_failed");
		const dollars = money(1, UNALLOCATED, { currency: "USD" });
		expect(
			await code(
				unknown,
				state("archived", { changedAt: TOO_OLD, money: dollars }),
			),
		).toBe("currency_mismatch");
		const late = money(1, UNALLOCATED, {
			occurredAt: "2026-10-01T06:30:00.000Z",
			occurredOn: "2026-10-01",
		});
		expect(
			await refusalOf(
				change(
					user,
					unknown,
					state("archived", { changedAt: TOO_OLD, money: late }),
				),
			),
		).toMatchObject({ fields: { changedAt: expect.any(String) as string } });
		expect(await code(unknown, state("archived", { money: late }))).toBe(
			"date_out_of_window",
		);
		expect(await code(unknown, state("archived"), { version: 9 })).toBe(
			"not_found",
		);
	});

	test("the version, then the state, then the slot or the target, then the money", async () => {
		expect(await code(goals.archived, state("archived"), { version: 9 })).toBe(
			"version_conflict",
		);
		expect(await code(goals.completed, { name: "X" }, { version: 9 })).toBe(
			"version_conflict",
		);
		// Already active, with no free place.
		expect(await code(goals.reached, state("active"))).toBe("validation_failed");
		// Below its target, with the wrong amount and a missing Goal.
		const wrong = money(1, toGoal(unknown));
		expect(await code(goals.short, state("completed", { money: wrong }))).toBe(
			"goal_not_reached",
		);
		// The wrong amount, with a missing Goal.
		expect(await code(goals.short, state("archived", { money: wrong }))).toBe(
			"validation_failed",
		);
	});

	test("a locked Goal before a bad target date", async () => {
		const locked = [goals.reached, goals.short, goals.empty].sort()[2]!;
		expect(await code(locked, { targetDate: "2020-01-01" }, { limit: 1 })).toBe(
			"goal_read_only",
		);
	});
});

describe("waiting for another writer", () => {
	test("a complete that waited on a withdrawal is judged by what is left", async () => {
		const userId = await blankUser("goal-change-wait");
		const { id } = await addGoal(owner, userId);
		const row = await addMoney(owner, userId, id, 3000000);
		const refused = await holdingGoal(
			owner,
			userId,
			id,
			(holder) =>
				holder.query(
					"UPDATE app.transactions SET amount_minor = 2999999 WHERE id = $1",
					[row],
				),
			() => refusalOf(commit(userId, id, state("completed"))),
		);
		expect(refused.code).toBe("goal_not_reached");
	});

	test("an edit whose Goal is deleted while it waits is 404", async () => {
		const userId = await blankUser("goal-change-gone");
		const { id } = await addGoal(owner, userId);
		const refused = await holdingGoal(
			owner,
			userId,
			id,
			(holder) => holder.query("DELETE FROM app.goals WHERE id = $1", [id]),
			() => refusalOf(commit(userId, id, { name: "New" })),
		);
		expect(refused.code).toBe("not_found");
	});

	// AC-F06-19's rule, for the money of two archives.
	test("two archives that move money into each other finish, and one is refused", async () => {
		const userId = await blankUser("goal-change-cross");
		const [a, b] = [await addGoal(owner, userId), await addGoal(owner, userId)];
		await addMoney(owner, userId, a.id, 500);
		await addMoney(owner, userId, b.id, 500);
		const move = (from: string, to: string) =>
			commit(
				userId,
				from,
				state("archived", { money: money(500, toGoal(to)) }),
			);
		const settled = await Promise.allSettled([
			move(a.id, b.id),
			move(b.id, a.id),
		]);
		// The second finds 10.00 where it confirmed 5.00, or an archived Goal: never a deadlock.
		const lost = settled.filter((each) => each.status === "rejected");
		expect(lost).toHaveLength(1);
		expect((await refusalOf(Promise.reject(lost[0]!.reason))).code).toBe(
			"validation_failed",
		);
	});
});
