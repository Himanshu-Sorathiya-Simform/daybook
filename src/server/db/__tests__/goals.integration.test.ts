import { randomUUID } from "node:crypto";
import type { Client, Pool, PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_ALL, GOLDEN_NOW } from "../../../../seed/golden";
import { toApiError } from "../../api/errors";
import {
	failure,
	indexesOf,
	openRuntime,
	type Row,
	rolledBack,
} from "./constraints";
import { connectOwner } from "./owner";
import { createUser } from "./private-rows";

/** The `app.goals` table and the Goal rows of `app.transactions` (F06 section 3, D-690): every
 * row a user writes goes through the runtime role with the user context set, as the data access
 * layer sets it. Each test rolls back. */

let owner: Client;
let runtime: Pool;
let user: string;
let other: string;

beforeAll(async () => {
	owner = await connectOwner();
	runtime = openRuntime();
	user = await createUser(owner, "goals");
	other = await createUser(owner, "goals-other");
});

afterAll(async () => {
	await owner?.query(`DELETE FROM auth."user" WHERE id = ANY($1)`, [
		[user, other],
	]);
	await Promise.all([owner?.end(), runtime?.end()]);
});

const CHECK = "23514";
const UNIQUE = "23505";
const FOREIGN_KEY = "23503";
const NOT_NULL = "23502";
const BAD_DATE = "22008";

const CREATED_AT = "2026-09-01T06:30:00.000Z";
const GOAL_TYPES = ["goal_contribution", "goal_withdrawal"] as const;
const OTHER_TYPES = ["income", "expense", "refund"] as const;

/** Golden Vacation (docs/03-golden-dataset.md, Setup) as a database row of `userId`. */
const goal = (changes: Row = {}, userId = user): Row => ({
	id: randomUUID(),
	user_id: userId,
	created_at: CREATED_AT,
	updated_at: CREATED_AT,
	name: "Vacation",
	target_minor: 3000000,
	target_date: "2027-03-31",
	icon: "plane",
	color: "teal",
	...changes,
});

const COMPLETED: Row = {
	state: "completed",
	completed_at: GOLDEN_NOW,
	completed_minor: 3000000,
};
const ARCHIVED: Row = { state: "archived", archived_at: GOLDEN_NOW };

/** Golden #22, 3,000.00 into Vacation on 15 October, as a row of `parent`. */
const goalRow = (parent: Row, changes: Row = {}): Row => ({
	id: randomUUID(),
	user_id: parent["user_id"] as string,
	created_at: GOLDEN_NOW,
	updated_at: GOLDEN_NOW,
	type: "goal_contribution",
	amount_minor: 300000,
	occurred_at: "2026-10-15T04:00:00Z",
	occurred_on: "2026-10-15",
	goal_id: parent["id"] as string,
	source: "manual",
	version: 1,
	...changes,
});

/** An income, expense or refund of 19 October: golden #24, Swiggy, with a category to suit. */
const plainRow = (type: (typeof OTHER_TYPES)[number], changes: Row = {}): Row => ({
	id: randomUUID(),
	user_id: user,
	created_at: GOLDEN_NOW,
	updated_at: GOLDEN_NOW,
	type,
	amount_minor: 64000,
	occurred_at: "2026-10-19T16:45:00Z",
	occurred_on: "2026-10-19",
	category: type === "income" ? "salary" : "food",
	payee: "Swiggy",
	source: "manual",
	version: 1,
	...changes,
});

type Table = "goals" | "transactions";

function insert(client: Client | PoolClient, table: Table, row: Row, suffix = "") {
	const columns = Object.keys(row);
	return client.query(
		`INSERT INTO app.${table} (${columns.join(", ")})
		 VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")}) ${suffix}`,
		Object.values(row),
	);
}

const asUser = <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> =>
	rolledBack(runtime, user, fn);

const deleteGoal = (client: Client | PoolClient, parent: Row) =>
	client.query("DELETE FROM app.goals WHERE id = $1", [parent["id"]]);

/** The refusal of inserting a Goal, or null. */
const goalRefusal = (changes: Row) =>
	asUser((client) => failure(insert(client, "goals", goal(changes))));

/** The refusal of inserting a Transaction once its Goal exists, or null. */
const rowRefusal = (build: (parent: Row) => Row, parentChanges: Row = {}) =>
	asUser(async (client) => {
		const parent = goal(parentChanges);
		await insert(client, "goals", parent);
		return failure(insert(client, "transactions", build(parent)));
	});

/** The refusal of updating a stored Goal with `set`, or null. */
const updateRefusal = (stored: Row, set: string) =>
	asUser(async (client) => {
		await insert(client, "goals", goal(stored));
		return failure(client.query(`UPDATE app.goals SET ${set}`));
	});

/** What `promise` rejects with; fails the test when it does not reject. */
async function rejection(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	throw new Error("Expected the statement to be refused");
}

describe("a Goal", () => {
	test("both golden Goals insert and read back, field for field", async () => {
		const stored = await asUser(async (client) => {
			await insert(client, "goals", goal());
			await insert(
				client,
				"goals",
				goal({
					name: "Emergency fund",
					target_minor: 10000000,
					target_date: null,
					icon: "shield",
					color: "blue",
				}),
			);
			return (
				await client.query(
					`SELECT name, target_minor::int AS target_minor, target_date::text, icon, color,
					        state, completed_at, completed_minor, archived_at, keep_editable, demo, version
					 FROM app.goals ORDER BY name`,
				)
			).rows;
		});
		const untouched = {
			state: "active",
			completed_at: null,
			completed_minor: null,
			archived_at: null,
			keep_editable: false,
			demo: false,
			version: 1,
		};
		expect(stored).toEqual([
			{
				name: "Emergency fund",
				target_minor: 10000000,
				target_date: null,
				icon: "shield",
				color: "blue",
				...untouched,
			},
			{
				name: "Vacation",
				target_minor: 3000000,
				target_date: "2027-03-31",
				icon: "plane",
				color: "teal",
				...untouched,
			},
		]);
	});

	test("two Goals may share a name", async () => {
		const refused = await asUser(async (client) => {
			await insert(client, "goals", goal());
			return failure(insert(client, "goals", goal()));
		});
		expect(refused).toBeNull();
	});

	test("a repeated id is refused by the primary key", async () => {
		const first = goal();
		const refused = await asUser(async (client) => {
			await insert(client, "goals", first);
			return failure(
				insert(client, "goals", goal({ id: first["id"] as string })),
			);
		});
		expect(refused).toEqual({ code: UNIQUE, constraint: "goals_pkey" });
	});

	// API-5: a repeated create inserts nothing and does not abort the transaction.
	test("ON CONFLICT DO NOTHING with no target inserts nothing on a repeated id", async () => {
		const first = goal();
		const counts = await asUser(async (client) => {
			await insert(client, "goals", first);
			const again = await insert(
				client,
				"goals",
				goal({ id: first["id"] as string, name: "Another" }),
				"ON CONFLICT DO NOTHING",
			);
			const names = await client.query("SELECT name FROM app.goals");
			return [again.rowCount, names.rows];
		});
		expect(counts).toEqual([0, [{ name: "Vacation" }]]);
	});

	test.each([
		"id",
		"user_id",
		"created_at",
		"updated_at",
		"name",
		"target_minor",
		"icon",
		"color",
		"state",
		"keep_editable",
		"demo",
		"version",
	])("may not miss %s", async (column) => {
		const refused = await goalRefusal({ [column]: null });
		// Without a user_id, row-level security refuses the row before the column does.
		expect(refused?.code).toBe(column === "user_id" ? "42501" : NOT_NULL);
	});

	describe("the name", () => {
		test.each([
			["one character", "V"],
			["60 characters", "v".repeat(60)],
			["60 code points of emoji, 120 UTF-16 units", "😀".repeat(60)],
			["spaces inside", "New car fund"],
			["Devanagari", "छुट्टी"],
			["quotes and a backslash", `Mum's "50th" \\ trip`],
		])("takes %s", async (_label, name) => {
			expect(await goalRefusal({ name })).toBeNull();
		});

		test.each([
			["an empty name", ""],
			["61 characters", "v".repeat(61)],
			["61 code points of emoji", "😀".repeat(61)],
			["a tab", "Vaca\ttion"],
			["a line feed", "Vaca\ntion"],
			["U+0001", "Vaca\u0001tion"],
			["U+001F", "Vaca\u001ftion"],
			["DEL, U+007F", "Vaca\u007ftion"],
			["a C1 control character, U+0085", "Vaca\u0085tion"],
			["a decomposed letter (not NFC)", "Cafe\u0301"],
		])("refuses %s", async (_label, name) => {
			expect(await goalRefusal({ name })).toEqual({
				code: CHECK,
				constraint: "goals_name_text",
			});
		});
	});

	describe("the target (MON-5)", () => {
		test.each([1, 3000000, 999999999999])("takes %i", async (target_minor) => {
			expect(await goalRefusal({ target_minor })).toBeNull();
		});

		test.each([0, -1, -3000000, 1000000000000])(
			"refuses %i",
			async (target_minor) => {
				expect(await goalRefusal({ target_minor })).toEqual({
					code: CHECK,
					constraint: "goals_target_range",
				});
			},
		);
	});

	describe("the target date", () => {
		// The window needs the request clock, so the table takes any day (BR-P2-43).
		test.each([
			["none", null],
			["a day already past", "2020-01-01"],
			["a leap day", "2028-02-29"],
			["the end of a month 360 months ahead", "2056-11-30"],
		])("takes %s", async (_label, target_date) => {
			expect(await goalRefusal({ target_date })).toBeNull();
		});

		test("refuses a day that does not exist", async () => {
			expect((await goalRefusal({ target_date: "2027-02-29" }))?.code).toBe(
				BAD_DATE,
			);
		});
	});

	// BR-F06-04, D-262
	describe("the icon and the color", () => {
		test.each([
			"piggy-bank",
			"shield",
			"plane",
			"house",
			"car",
			"bike",
			"graduation-cap",
			"laptop",
			"smartphone",
			"camera",
			"gift",
			"heart",
			"baby",
		])("takes the icon %s", async (icon) => {
			expect(await goalRefusal({ icon })).toBeNull();
		});

		test.each(["home", "Plane", "plane ", "rocket", "piggy_bank", ""])(
			"refuses the icon %j",
			async (icon) => {
				expect(await goalRefusal({ icon })).toEqual({
					code: CHECK,
					constraint: "goals_icon_values",
				});
			},
		);

		test.each([
			"blue",
			"teal",
			"green",
			"lime",
			"amber",
			"orange",
			"pink",
			"purple",
		])("takes the color %s", async (color) => {
			expect(await goalRefusal({ color })).toBeNull();
		});

		test.each(["red", "Blue", "#0000ff", "teal ", ""])(
			"refuses the color %j",
			async (color) => {
				expect(await goalRefusal({ color })).toEqual({
					code: CHECK,
					constraint: "goals_color_values",
				});
			},
		);
	});

	describe("the state and its fields (F06 section 3)", () => {
		test.each([
			["active with none of them", {}],
			["completed with its time and amount", COMPLETED],
			["archived with its time", ARCHIVED],
		])("takes %s", async (_label, changes) => {
			expect(await goalRefusal(changes)).toBeNull();
		});

		test.each<[string, Row]>([
			["an active Goal with a completion time", { completed_at: GOLDEN_NOW }],
			[
				"an active Goal with a completion amount",
				{ completed_minor: 3000000 },
			],
			["an active Goal with an archive time", { archived_at: GOLDEN_NOW }],
			[
				"a completed Goal without its time",
				{ ...COMPLETED, completed_at: null },
			],
			[
				"a completed Goal without its amount",
				{ ...COMPLETED, completed_minor: null },
			],
			[
				"a completed Goal with an archive time",
				{ ...COMPLETED, archived_at: GOLDEN_NOW },
			],
			["a completed Goal with nothing", { state: "completed" }],
			["an archived Goal without its time", { state: "archived" }],
			[
				"an archived Goal with a completion time",
				{ ...ARCHIVED, completed_at: GOLDEN_NOW },
			],
			[
				"an archived Goal with a completion amount",
				{ ...ARCHIVED, completed_minor: 3000000 },
			],
			["an unknown state", { state: "paused" }],
			["locked, which is computed and never stored", { state: "locked" }],
			["a state in capitals", { state: "ACTIVE" }],
			["an empty state", { state: "" }],
		])("refuses %s", async (_label, changes) => {
			expect(await goalRefusal(changes)).toEqual({
				code: CHECK,
				constraint: "goals_state_fields",
			});
		});

		test.each<[string, Row, string]>([
			[
				"complete",
				{},
				`state = 'completed', completed_at = '${GOLDEN_NOW}', completed_minor = 3000000`,
			],
			["archive", {}, `state = 'archived', archived_at = '${GOLDEN_NOW}'`],
			[
				"reopen a completed Goal",
				COMPLETED,
				"state = 'active', completed_at = NULL, completed_minor = NULL",
			],
			[
				"reopen an archived Goal",
				ARCHIVED,
				"state = 'active', archived_at = NULL",
			],
		])("an update can %s", async (_label, stored, set) => {
			expect(await updateRefusal(stored, set)).toBeNull();
		});

		test.each<[string, Row, string]>([
			["complete without its fields", {}, "state = 'completed'"],
			["archive without its time", {}, "state = 'archived'"],
			["reopen and keep the completion fields", COMPLETED, "state = 'active'"],
			["reopen and keep the archive time", ARCHIVED, "state = 'active'"],
		])("an update can't %s", async (_label, stored, set) => {
			expect(await updateRefusal(stored, set)).toEqual({
				code: CHECK,
				constraint: "goals_state_fields",
			});
		});
	});

	describe("the amount it was completed with (D-680)", () => {
		test.each([
			["exactly the target", 3000000],
			["one unit more", 3000001],
			["more than the largest single amount, being a sum", 1000000000000],
			["the largest whole number JSON keeps", Number.MAX_SAFE_INTEGER],
		])("takes %s", async (_label, completed_minor) => {
			expect(await goalRefusal({ ...COMPLETED, completed_minor })).toBeNull();
		});

		test.each([2999999, 0, -3000000])("refuses %i", async (completed_minor) => {
			expect(await goalRefusal({ ...COMPLETED, completed_minor })).toEqual({
				code: CHECK,
				constraint: "goals_completed_reached_target",
			});
		});

		test("the target can't be raised above it", async () => {
			expect(await updateRefusal(COMPLETED, "target_minor = 3000001")).toEqual(
				{
					code: CHECK,
					constraint: "goals_completed_reached_target",
				},
			);
		});
	});

	// BR-F06-10: both instants are clamped to the Goal's creation.
	describe("the end of a Goal is never before its creation", () => {
		const before = "2026-09-01T06:29:59.999Z";

		test("takes the very instant it was created", async () => {
			expect(
				await goalRefusal({ ...COMPLETED, completed_at: CREATED_AT }),
			).toBeNull();
			expect(
				await goalRefusal({ ...ARCHIVED, archived_at: CREATED_AT }),
			).toBeNull();
		});

		test.each<[string, Row]>([
			["completion", { ...COMPLETED, completed_at: before }],
			["archive", { ...ARCHIVED, archived_at: before }],
		])("refuses a %s one millisecond before it", async (_label, changes) => {
			expect(await goalRefusal(changes)).toEqual({
				code: CHECK,
				constraint: "goals_ended_after_created",
			});
		});
	});

	test.each([0, -1])("refuses version %i", async (version) => {
		expect(await goalRefusal({ version })).toEqual({
			code: CHECK,
			constraint: "goals_version_positive",
		});
	});

	test("takes a higher version, the demo flag and the editable choice", async () => {
		expect(
			await goalRefusal({ version: 7, demo: true, keep_editable: true }),
		).toBeNull();
	});

	test("the primary key and the key on user and id are the only indexes", async () => {
		const indexes = await indexesOf(owner, "goals");
		expect(Object.keys(indexes)).toEqual(["goals_pkey", "goals_user_id_id_key"]);
		expect(indexes["goals_user_id_id_key"]).toContain(
			"USING btree (user_id, id)",
		);
	});
});

describe("a Goal Transaction (TXN-1 to TXN-4, BR-F03-01)", () => {
	test("the five golden Goal rows insert and sum to golden progress", async () => {
		const rows = GOLDEN_ALL.filter((row) => row.goalId !== null);
		expect(rows.map((row) => row.golden)).toEqual([3, 9, 14, 22, 23]);
		const progress = await asUser(async (client) => {
			const goals = new Map(
				[...new Set(rows.map((row) => row.goalId as string))].map((id) => [
					id,
					// A fresh id, so this never meets a golden load on the same database.
					goal({ name: id.endsWith("2") ? "Vacation" : "Emergency fund" }),
				]),
			);
			for (const parent of goals.values())
				await insert(client, "goals", parent);
			for (const row of rows) {
				await insert(
					client,
					"transactions",
					goalRow(goals.get(row.goalId as string) as Row, {
						type: row.type,
						amount_minor: row.amountMinor,
						occurred_at: row.occurredAt,
						occurred_on: row.occurredOn,
					}),
				);
			}
			return (
				await client.query(
					`SELECT g.name, sum(CASE t.type WHEN 'goal_contribution' THEN t.amount_minor
					                                ELSE -t.amount_minor END)::int AS progress
					 FROM app.goals g JOIN app.transactions t ON t.goal_id = g.id
					 GROUP BY g.name ORDER BY g.name`,
				)
			).rows;
		});
		expect(progress).toEqual([
			{ name: "Emergency fund", progress: 1000000 },
			{ name: "Vacation", progress: 500000 },
		]);
	});

	test.each(GOAL_TYPES)(
		"a %s reads back with its Goal and without category, payee or description",
		async (type) => {
			const stored = await asUser(async (client) => {
				const parent = goal();
				await insert(client, "goals", parent);
				await insert(client, "transactions", goalRow(parent, { type }));
				return (
					await client.query(
						`SELECT type, goal_id = $1 AS linked, category, payee, description, note,
						        subscription_id, due_on, edited
						 FROM app.transactions`,
						[parent["id"]],
					)
				).rows;
			});
			expect(stored).toEqual([
				{
					type,
					linked: true,
					category: null,
					payee: null,
					description: null,
					note: null,
					subscription_id: null,
					due_on: null,
					edited: false,
				},
			]);
		},
	);

	describe.each(GOAL_TYPES)("%s", (type) => {
		test("takes a note and the demo flag", async () => {
			expect(
				await rowRefusal((parent) =>
					goalRow(parent, { type, note: "Bonus\nfrom work", demo: true }),
				),
			).toBeNull();
		});

		test.each<[string, Row]>([
			["no Goal", { goal_id: null }],
			["an expense category", { category: "food" }],
			["an income category", { category: "salary" }],
			["a payee", { payee: "Swiggy" }],
			["a description", { description: "Monthly saving" }],
			[
				"the source of a charge",
				{ source: "subscription", due_on: "2026-10-15" },
			],
			[
				"a category and payee in place of its Goal",
				{ goal_id: null, category: "food", payee: "Swiggy" },
			],
		])("refuses %s", async (_label, changes) => {
			const refused = await rowRefusal((parent) =>
				goalRow(parent, { type, ...changes }),
			);
			// An income category also breaks the category key; the check is judged first.
			expect(refused).toEqual({
				code: CHECK,
				constraint: "transactions_type_fields",
			});
		});

		test("still obeys the amount and note checks", async () => {
			expect(
				await rowRefusal((parent) =>
					goalRow(parent, { type, amount_minor: 0 }),
				),
			).toEqual({ code: CHECK, constraint: "transactions_amount_range" });
			expect(
				await rowRefusal((parent) => goalRow(parent, { type, note: "" })),
			).toEqual({ code: CHECK, constraint: "transactions_note_text" });
		});
	});

	describe.each(OTHER_TYPES)("%s", (type) => {
		test("still inserts with a category and a payee", async () => {
			expect(await rowRefusal(() => plainRow(type))).toBeNull();
		});

		test.each<[string, (parent: Row) => Row]>([
			["a Goal", (parent) => ({ goal_id: parent["id"] as string })],
			["no category", () => ({ category: null })],
			["no payee", () => ({ payee: null })],
			["neither category nor payee", () => ({ category: null, payee: null })],
			[
				"a Goal in place of both",
				(parent) => ({
					goal_id: parent["id"] as string,
					category: null,
					payee: null,
				}),
			],
		])("refuses %s", async (_label, changes) => {
			expect(
				await rowRefusal((parent) => plainRow(type, changes(parent))),
			).toEqual({ code: CHECK, constraint: "transactions_type_fields" });
		});
	});

	test.each(["goal", "goal_transfer", "GOAL_CONTRIBUTION", "transfer", ""])(
		"refuses the type %j",
		async (type) => {
			expect(await rowRefusal(() => plainRow("expense", { type }))).toEqual({
				code: CHECK,
				constraint: "transactions_type_values",
			});
		},
	);

	describe("an update", () => {
		/** The refusal of an update of a stored row, or null. */
		const change = (build: (parent: Row) => Row, set: string) =>
			asUser(async (client) => {
				const parent = goal();
				await insert(client, "goals", parent);
				await insert(client, "transactions", build(parent));
				return failure(client.query(`UPDATE app.transactions SET ${set}`));
			});

		// BR-F03-02: the types change only within their group.
		test("can turn a contribution into a withdrawal and back", async () => {
			expect(
				await change(
					(parent) => goalRow(parent),
					"type = 'goal_withdrawal'",
				),
			).toBeNull();
			expect(
				await change(
					(parent) => goalRow(parent, { type: "goal_withdrawal" }),
					"type = 'goal_contribution'",
				),
			).toBeNull();
		});

		test("can't turn an expense into a contribution or a contribution into an expense", async () => {
			const refused = {
				code: CHECK,
				constraint: "transactions_type_fields",
			};
			expect(
				await change(
					() => plainRow("expense"),
					"type = 'goal_contribution'",
				),
			).toEqual(refused);
			expect(
				await change((parent) => goalRow(parent), "type = 'expense'"),
			).toEqual(refused);
		});

		test("can't take a Goal row off its Goal", async () => {
			expect(
				await change((parent) => goalRow(parent), "goal_id = NULL"),
			).toEqual({ code: CHECK, constraint: "transactions_type_fields" });
		});

		test("can move a row to another of the user's Goals", async () => {
			const moved = await asUser(async (client) => {
				const [from, to] = [goal(), goal()];
				await insert(client, "goals", from);
				await insert(client, "goals", to);
				await insert(client, "transactions", goalRow(from));
				await client.query("UPDATE app.transactions SET goal_id = $1", [
					to["id"],
				]);
				// The first Goal is free to go, so the row really left it.
				return (await deleteGoal(client, from)).rowCount;
			});
			expect(moved).toBe(1);
		});
	});
});

describe("the composite key to the Goal (BR-P2-06, AC-P2-05)", () => {
	const MISSING = { code: FOREIGN_KEY, constraint: "transactions_goal_fk" };

	test("refuses a Goal that does not exist, as parent_missing", async () => {
		const error = await asUser((client) =>
			rejection(insert(client, "transactions", goalRow(goal()))),
		);
		expect(await failure(Promise.reject(error))).toEqual(MISSING);
		expect(toApiError(error).code).toBe("parent_missing");
	});

	test("refuses another user's Goal, though it exists, on insert and on update", async () => {
		const theirs = goal({}, other);
		await insert(owner, "goals", theirs);
		try {
			const inserted = await asUser((client) =>
				rejection(
					insert(
						client,
						"transactions",
						goalRow(theirs, { user_id: user }),
					),
				),
			);
			expect(await failure(Promise.reject(inserted))).toEqual(MISSING);
			// The same answer as for a Goal that does not exist, so its existence stays hidden.
			expect(toApiError(inserted).code).toBe("parent_missing");

			const moved = await asUser(async (client) => {
				const mine = goal();
				await insert(client, "goals", mine);
				await insert(client, "transactions", goalRow(mine));
				return failure(
					client.query("UPDATE app.transactions SET goal_id = $1", [
						theirs["id"],
					]),
				);
			});
			expect(moved).toEqual(MISSING);
		} finally {
			await deleteGoal(owner, theirs);
		}
	});
});

describe("deleting a Goal (BR-F06-19, BR-F06-20)", () => {
	test("a Goal with no Transactions goes", async () => {
		const deleted = await asUser(async (client) => {
			const parent = goal();
			await insert(client, "goals", parent);
			return deleteGoal(client, parent);
		});
		expect(deleted.rowCount).toBe(1);
	});

	test("a Goal with a Transaction is refused, as has_dependents", async () => {
		const error = await asUser(async (client) => {
			const parent = goal();
			await insert(client, "goals", parent);
			await insert(client, "transactions", goalRow(parent));
			return rejection(deleteGoal(client, parent));
		});
		expect(await failure(Promise.reject(error))).toEqual({
			code: FOREIGN_KEY,
			constraint: "transactions_goal_fk",
		});
		expect(toApiError(error).code).toBe("has_dependents");
	});

	test("it goes once its Transactions are deleted, and other rows stay", async () => {
		const left = await asUser(async (client) => {
			const [first, second] = [goal(), goal({ name: "Emergency fund" })];
			await insert(client, "goals", first);
			await insert(client, "goals", second);
			await insert(client, "transactions", goalRow(first));
			await insert(
				client,
				"transactions",
				goalRow(first, { type: "goal_withdrawal" }),
			);
			await insert(client, "transactions", goalRow(second));
			await insert(client, "transactions", plainRow("expense"));
			await client.query("DELETE FROM app.transactions WHERE goal_id = $1", [
				first["id"],
			]);
			await deleteGoal(client, first);
			const goals = await client.query("SELECT name FROM app.goals");
			const rows = await client.query(
				"SELECT type FROM app.transactions ORDER BY type",
			);
			return [goals.rows, rows.rows];
		});
		expect(left).toEqual([
			[{ name: "Emergency fund" }],
			[{ type: "expense" }, { type: "goal_contribution" }],
		]);
	});

	test("the Goal key has no delete action, so a delete never detaches a row silently", async () => {
		const result = await owner.query<{ definition: string }>(
			`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
			 WHERE conname = 'transactions_goal_fk'`,
		);
		expect(result.rows).toEqual([
			{
				definition:
					"FOREIGN KEY (user_id, goal_id) REFERENCES app.goals(user_id, id)",
			},
		]);
	});

	test("deleting the user removes Goals in every state and their Transactions", async () => {
		const doomed = await createUser(owner, "goals-delete");
		await owner.query("BEGIN");
		try {
			for (const changes of [{}, COMPLETED, ARCHIVED]) {
				const parent = goal(changes, doomed);
				await insert(owner, "goals", parent);
				await insert(owner, "transactions", goalRow(parent));
			}
			await owner.query(`DELETE FROM auth."user" WHERE id = $1`, [doomed]);
			const left = await owner.query<{ n: number }>(
				`SELECT ((SELECT count(*) FROM app.goals WHERE user_id = $1)
				       + (SELECT count(*) FROM app.transactions WHERE user_id = $1))::int AS n`,
				[doomed],
			);
			expect(left.rows[0]?.n).toBe(0);
		} finally {
			await owner.query("ROLLBACK");
			await owner.query(`DELETE FROM auth."user" WHERE id = $1`, [doomed]);
		}
	});
});

describe("the index on a Goal's Transactions (D-48)", () => {
	test("holds Goal rows alone, led by user_id", async () => {
		const indexes = await indexesOf(owner, "transactions");
		expect(indexes["transactions_goal_idx"]).toContain(
			"USING btree (user_id, goal_id, occurred_on) WHERE (goal_id IS NOT NULL)",
		);
	});

	/** The plan of `query` as the runtime role, with table scans off, so a tiny test table
	 * does not hide an index that can't serve. */
	const planOf = (query: string, values: unknown[] = []) =>
		asUser(async (client) => {
			await client.query("SET LOCAL enable_seqscan = off");
			const result = await client.query<{ "QUERY PLAN": string }>(
				`EXPLAIN ${query}`,
				values,
			);
			return result.rows.map((row) => row["QUERY PLAN"]).join("\n");
		});

	test("serves one Goal's Transactions up to a date as index conditions", async () => {
		const plan = await planOf(
			`SELECT sum(amount_minor) FROM app.transactions
			 WHERE goal_id = $1 AND occurred_on <= $2`,
			[randomUUID(), "2026-10-31"],
		);
		expect(plan).toContain("transactions_goal_idx");
		expect(plan).toMatch(/Index Cond:[^\n]*goal_id[^\n]*occurred_on/);
	});
});

describe("the migration that added them (0010)", () => {
	test("gave the table forced row-level security with exactly the two policies", async () => {
		const table = await owner.query(
			`SELECT relrowsecurity, relforcerowsecurity FROM pg_class
			 WHERE oid = 'app.goals'::regclass`,
		);
		expect(table.rows).toEqual([
			{ relrowsecurity: true, relforcerowsecurity: true },
		]);
		const policies = await owner.query<{ policyname: string }>(
			`SELECT policyname FROM pg_policies
			 WHERE schemaname = 'app' AND tablename = 'goals' ORDER BY policyname`,
		);
		expect(policies.rows.map((row) => row.policyname)).toEqual([
			"owner_isolation",
			"system_access",
		]);
	});

	test("every constraint the Goals rules rely on exists and is validated", async () => {
		const result = await owner.query<{ conname: string; valid: boolean }>(
			`SELECT conname, convalidated AS valid FROM pg_constraint
			 WHERE contype <> 'n' AND (conrelid = 'app.goals'::regclass
			       OR (conrelid = 'app.transactions'::regclass
			           AND conname IN ('transactions_goal_fk', 'transactions_type_fields',
			                           'transactions_type_values')))
			 ORDER BY conname`,
		);
		expect(result.rows).toEqual(
			[
				"goals_color_values",
				"goals_completed_reached_target",
				"goals_ended_after_created",
				"goals_icon_values",
				"goals_name_text",
				"goals_pkey",
				"goals_state_fields",
				"goals_target_range",
				"goals_user_id_id_key",
				"goals_user_id_user_id_fk",
				"goals_version_positive",
				"transactions_goal_fk",
				"transactions_type_fields",
				"transactions_type_values",
			].map((conname) => ({ conname, valid: true })),
		);
	});
});
