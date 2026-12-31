import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { insertProfile } from "../../../../../seed/load-golden";
import { closeOwner, connectOwner } from "../../../db/__tests__/owner";
import { createUser } from "../../../db/__tests__/private-rows";
import { asUser, uuidV7At } from "../../transactions/__tests__/helpers";
import type { Tx } from "../../with-user";
import { checkGoalDelete, checkGoalEdit } from "../checks";
import {
	addGoal,
	addMoney,
	COMPLETED,
	contextWithLimit,
	refusalOf,
} from "./helpers";

/** The checks of an edit and a delete of a Goal Transaction (F03 section 11's step 5, BR-F03-13,
 * BR-F03-14, BR-F06-11, D-237), on their own: they lock, read and judge, and write nothing. */

let owner: Client;
let user: string;
/** From holds 500.00 in and 200.00 out, To 1,000.00, Done (completed) and Demo 1.00, Thin 1.00 in
 * and 0.01 out. */
const goal: Record<"from" | "to" | "done" | "demo" | "thin", string> = {
	from: "",
	to: "",
	done: "",
	demo: "",
	thin: "",
};
const row: Record<"in" | "out" | "to" | "done" | "demo" | "thin", string> = {
	in: "",
	out: "",
	to: "",
	done: "",
	demo: "",
	thin: "",
};
const GONE = uuidV7At("2026-10-01T00:00:00.000Z");

beforeAll(async () => {
	owner = await connectOwner();
	user = await createUser(owner, "goal-checks");
	await insertProfile(owner, user);
	const add = async (
		key: keyof typeof goal,
		fields: Parameters<typeof addGoal>[2],
	) => {
		goal[key] = (await addGoal(owner, user, fields)).id;
	};
	const oldest = "2025-01-01T00:00:00.000Z";
	await add("from", { name: "From", createdAt: oldest, updatedAt: oldest });
	await add("to", { name: "To" });
	await add("done", { ...COMPLETED, name: "Done" });
	await add("demo", { name: "Demo", demo: true });
	await add("thin", { name: "Thin" });
	row.in = await addMoney(owner, user, goal.from, 50000);
	row.out = await addMoney(owner, user, goal.from, -20000);
	row.to = await addMoney(owner, user, goal.to, 100000);
	row.done = await addMoney(owner, user, goal.done, 100);
	row.demo = await addMoney(owner, user, goal.demo, 100, { demo: true });
	row.thin = await addMoney(owner, user, goal.thin, 100);
	await addMoney(owner, user, goal.thin, -1);
});

afterAll(() => closeOwner(owner, user ? [user] : []));

type Goal = keyof typeof goal | "gone";
const idOf = (key: Goal) => (key === "gone" ? GONE : goal[key]);

/** Every case of a test in one transaction, since a refusal here sends nothing. */
const inOne = async (cases: (tx: Tx) => Promise<void>): Promise<void> => {
	await asUser(user, cases);
};

const edit = (
	tx: Tx,
	[id, from, demo = false]: [id: string, from: Goal, demo?: boolean],
	[kind, amountMinor, to]: [kind: "in" | "out", amountMinor: number, to: Goal],
	limit: number | null = null,
) =>
	checkGoalEdit(
		tx,
		contextWithLimit(user, limit),
		{ id, demo, goalId: idOf(from) },
		{
			type: kind === "in" ? "goal_contribution" : "goal_withdrawal",
			amountMinor,
			goalId: idOf(to),
		},
	);

const BELOW = {
	code: "validation_failed",
	fields: {
		amountMinor:
			"This would take From below zero. Change or remove a withdrawal first.",
	},
};

describe("an edit that stays on its Goal", () => {
	test("is judged with the row's new amount in place of its old one", () =>
		inOne(async (tx) => {
			// 200.00 is out, so the row in may shrink to 200.00.
			await expect(
				edit(tx, [row.in, "from"], ["in", 20000, "from"]),
			).resolves.toBeUndefined();
			expect(
				await refusalOf(edit(tx, [row.in, "from"], ["in", 19999, "from"])),
			).toMatchObject(BELOW);
			await expect(
				edit(tx, [row.out, "from"], ["out", 50000, "from"]),
			).resolves.toBeUndefined();
			expect(
				(
					await refusalOf(
						edit(tx, [row.out, "from"], ["out", 50001, "from"]),
					)
				).fields,
			).toEqual({
				amountMinor: "You can take out at most ₹500.00 from From.",
			});
		}));

	test("is refused on a Goal that ended or is locked, and is no matter of demo data", () =>
		inOne(async (tx) => {
			expect(
				await refusalOf(edit(tx, [row.done, "done"], ["in", 100, "done"])),
			).toMatchObject({
				code: "goal_read_only",
				message: "Done is completed, so its Transactions can't be changed.",
				details: { goalId: goal.done, state: "completed", locked: false },
			});
			expect(
				await refusalOf(edit(tx, [row.to, "to"], ["in", 100, "to"], 1)),
			).toMatchObject({
				code: "goal_read_only",
				message:
					"To is locked. Upgrade, or choose it as your editable Goal.",
			});
			await expect(
				edit(tx, [row.to, "to", true], ["in", 100, "to"]),
			).resolves.toBeUndefined();
		}));

	test("judges nothing when the Goal is gone: its row went with it", () =>
		inOne(async (tx) => {
			await expect(
				edit(tx, [row.in, "gone"], ["out", 999999, "gone"]),
			).resolves.toBeUndefined();
		}));
});

describe("an edit that moves to another Goal", () => {
	test("takes the money along, in or out", () =>
		inOne(async (tx) => {
			await expect(
				edit(tx, [row.to, "to"], ["in", 100000, "from"]),
			).resolves.toBeUndefined();
			await expect(
				edit(tx, [row.out, "from"], ["out", 100000, "to"]),
			).resolves.toBeUndefined();
			await expect(
				edit(tx, [row.in, "gone"], ["in", 100, "to"]),
			).resolves.toBeUndefined();
		}));

	test("leaves neither Goal below zero", () =>
		inOne(async (tx) => {
			expect(
				await refusalOf(edit(tx, [row.in, "from"], ["in", 50000, "to"])),
			).toMatchObject(BELOW);
			expect(
				(await refusalOf(edit(tx, [row.out, "from"], ["out", 100001, "to"])))
					.fields,
			).toEqual({
				amountMinor: "You can take out at most ₹1,000.00 from To.",
			});
		}));

	test("needs a Goal that exists, and a demo one for demo data", () =>
		inOne(async (tx) => {
			expect(
				await refusalOf(edit(tx, [row.to, "to"], ["in", 100, "gone"])),
			).toMatchObject({
				code: "parent_missing",
				fields: { goalId: "Choose a Goal." },
			});
			expect(
				await refusalOf(
					edit(tx, [row.demo, "demo", true], ["in", 100, "to"]),
				),
			).toMatchObject({
				code: "validation_failed",
				fields: {
					goalId: "Demo Transactions can only move between demo Goals.",
				},
			});
			await expect(
				edit(tx, [row.to, "to", true], ["in", 100, "demo"]),
			).resolves.toBeUndefined();
		}));

	test("needs both Goals to take it, and names the one it leaves first", () =>
		inOne(async (tx) => {
			expect(
				(await refusalOf(edit(tx, [row.to, "to"], ["in", 100, "done"])))
					.message,
			).toBe("Done is completed. Reopen it to add money.");
			expect(
				(await refusalOf(edit(tx, [row.out, "from"], ["out", 100, "done"])))
					.message,
			).toBe("Done is completed, so its Transactions can't be changed.");
			expect(
				(
					await refusalOf(
						edit(tx, [row.done, "done"], ["in", 100, "demo"], 1),
					)
				).message,
			).toBe("Done is completed, so its Transactions can't be changed.");
		}));
});

describe("a delete", () => {
	const remove = (tx: Tx, id: string, from: Goal) =>
		checkGoalDelete(tx, contextWithLimit(user, null), {
			id,
			goalId: idOf(from),
		});

	test("goes through on an active Goal that keeps zero or more, or on one that is gone", () =>
		inOne(async (tx) => {
			await expect(remove(tx, row.out, "from")).resolves.toBeUndefined();
			await expect(remove(tx, row.to, "to")).resolves.toBeUndefined();
			await expect(remove(tx, row.in, "gone")).resolves.toBeUndefined();
		}));

	test("is refused when the rest would be below zero, or the Goal has ended", () =>
		inOne(async (tx) => {
			expect(await refusalOf(remove(tx, row.in, "from"))).toMatchObject(BELOW);
			// One paisa short is short.
			expect((await refusalOf(remove(tx, row.thin, "thin"))).fields).toEqual({
				amountMinor:
					"This would take Thin below zero. Change or remove a withdrawal first.",
			});
			expect(await refusalOf(remove(tx, row.done, "done"))).toMatchObject({
				code: "goal_read_only",
				message: "Done is completed, so its Transactions can't be changed.",
			});
		}));
});
