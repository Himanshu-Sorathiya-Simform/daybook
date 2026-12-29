// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { z } from "zod";

import { maxMinor } from "@/lib/currency";
import { uuidV7 } from "@/lib/ids";

import { GOAL_COLORS, GOAL_ICONS } from "../model";
import {
	goalCreateSchema,
	goalDeleteSchema,
	goalEditableSchema,
	goalEditSchema,
	goalShareSchema,
	goalStateSchema,
	goalTakeOutSchema,
	goalUndoSchema,
	goalWindowIssues,
	isStateChange,
	targetDateIssue,
	targetDateMax,
} from "../schemas";

/** The golden clock: 2026-11-02T12:00:00+05:30. */
const NOW = new Date("2026-11-02T06:30:00.000Z");
const AT = NOW.toISOString();
const id = (n: number) => `0199a000-0000-7000-8001-${String(n).padStart(12, "0")}`;

type Body = Record<string, unknown>;

/** The issues a schema reports for `input`: `path: message`, in order, or `[]` when it passes. */
function issues(schema: z.ZodType, input: unknown): string[] {
	const result = schema.safeParse(input);
	if (result.success) return [];
	return result.error.issues.map(
		(issue) => `${issue.path.join(".")}: ${issue.message}`,
	);
}

const SYSTEM = "Daybook sets this field.";
const LARGEST = "The largest amount is 999,999,999.99.";
const ZERO = "Enter an amount above zero.";
const WHOLE = "Send the amount as a whole number of minor units.";
const NOT_FIT = "The date doesn't match the time.";
const IDS = "Each Transaction needs its own id.";

const opening = (changes: Body = {}) => ({
	id: id(90),
	amountMinor: 200000,
	occurredAt: AT,
	occurredOn: "2026-11-02",
	...changes,
});
const create = (changes: Body = {}) => ({
	id: id(1),
	name: "Vacation",
	targetMinor: 3000000,
	currency: "INR",
	targetDate: "2027-03-31",
	icon: "plane",
	color: "teal",
	createdAt: AT,
	...changes,
});
const without = (body: Body, field: string) => {
	const rest = { ...body };
	delete rest[field];
	return rest;
};

describe("create (BR-F06-01, BR-F06-41)", () => {
	const refused = (changes: Body) => issues(goalCreateSchema, create(changes));

	test("reads a Goal, with and without an opening amount", () => {
		expect(goalCreateSchema.parse(create())).toEqual({
			...create(),
			opening: null,
		});
		expect(goalCreateSchema.parse(create({ opening: opening() }))).toEqual(
			create({ opening: opening() }),
		);
	});

	test("trims the name and lowers the ids", () => {
		const body = goalCreateSchema.parse(
			create({ id: id(1).toUpperCase(), name: "  Vacation " }),
		);
		expect([body.id, body.name]).toEqual([id(1), "Vacation"]);
	});

	test("no target date, left out or null, is null", () => {
		expect(
			goalCreateSchema.parse(without(create(), "targetDate")).targetDate,
		).toBeNull();
		expect(
			goalCreateSchema.parse(create({ targetDate: null })).targetDate,
		).toBeNull();
	});

	test("takes every icon and color", () => {
		for (const icon of GOAL_ICONS) expect(refused({ icon })).toEqual([]);
		for (const color of GOAL_COLORS) expect(refused({ color })).toEqual([]);
	});

	test.each<[string, Body, string[]]>([
		["an empty name", { name: " " }, ["name: Name your Goal, like Vacation."]],
		[
			"61 characters",
			{ name: "v".repeat(61) },
			["name: Use 60 characters or fewer."],
		],
		[
			"a control character",
			{ name: "a\u0001b" },
			["name: Remove unsupported characters."],
		],
		["a target of 0", { targetMinor: 0 }, [`targetMinor: ${ZERO}`]],
		["a target below 0", { targetMinor: -1 }, [`targetMinor: ${ZERO}`]],
		["a fraction of a unit", { targetMinor: 1.5 }, [`targetMinor: ${WHOLE}`]],
		[
			"a target too large to be exact, once",
			{ targetMinor: 2 ** 53 },
			[`targetMinor: ${WHOLE}`],
		],
		["a target as text", { targetMinor: "100" }, [`targetMinor: ${WHOLE}`]],
		[
			"a target past the largest",
			{ targetMinor: maxMinor("INR") + 1 },
			[`targetMinor: ${LARGEST}`],
		],
		["an unknown icon", { icon: "home" }, ["icon: Choose an icon."]],
		["an unknown color", { color: "red" }, ["color: Choose a color."]],
		[
			"an unknown currency",
			{ currency: "AUD" },
			["currency: Use a supported currency."],
		],
		[
			"a day that does not exist",
			{ targetDate: "2027-02-29" },
			["targetDate: Use a date as YYYY-MM-DD."],
		],
		[
			"an id of another version",
			{ id: crypto.randomUUID() },
			["id: Use a UUIDv7 id."],
		],
		[
			"a time without a zone",
			{ createdAt: "2026-11-02T06:30:00" },
			["createdAt: Use an ISO date and time in UTC."],
		],
	])("refuses %s", (_label, changes, expected) => {
		expect(refused(changes)).toEqual(expected);
	});

	test.each([
		"id",
		"name",
		"targetMinor",
		"currency",
		"icon",
		"color",
		"createdAt",
	])("needs %s", (field) => {
		const found = issues(goalCreateSchema, without(create(), field));
		expect(found).toHaveLength(1);
		expect(found[0]).toMatch(new RegExp(`^${field}: `));
	});

	test("the largest target follows the currency", () => {
		for (const currency of ["INR", "JPY", "KWD"] as const) {
			const targetMinor = maxMinor(currency);
			expect(refused({ currency, targetMinor })).toEqual([]);
			expect(refused({ currency, targetMinor: targetMinor + 1 })).toHaveLength(
				1,
			);
		}
	});

	test.each([
		"state",
		"completedAt",
		"completedMinor",
		"archivedAt",
		"keepEditable",
		"demo",
		"version",
		"updatedAt",
		"progressMinor",
		"locked",
	])("refuses %s, which only Daybook sets", (field) => {
		expect(refused({ [field]: null })).toEqual([`${field}: ${SYSTEM}`]);
	});

	test("refuses an unknown field, on the Goal and in its opening amount", () => {
		expect(refused({ userId: id(9) })).toHaveLength(1);
		expect(refused({ opening: opening({ note: "x" }) })).toHaveLength(1);
	});

	describe("the opening amount", () => {
		test("may be the whole target, and not a unit more", () => {
			expect(refused({ opening: opening({ amountMinor: 3000000 }) })).toEqual(
				[],
			);
			expect(refused({ opening: opening({ amountMinor: 3000001 }) })).toEqual([
				"opening.amountMinor: Enter no more than the target.",
			]);
		});

		test.each<[string, Body, string]>([
			["0", { amountMinor: 0 }, `amountMinor: ${ZERO}`],
			[
				"a time with seconds",
				{ occurredAt: "2026-11-02T06:30:15.000Z" },
				"occurredAt: Use a time in whole minutes.",
			],
			[
				"a day the time never has",
				{ occurredOn: "2026-11-04" },
				`occurredOn: ${NOT_FIT}`,
			],
			["a bad id", { id: "x" }, "id: Use a UUIDv7 id."],
		])("refuses %s", (_label, changes, expected) => {
			expect(refused({ opening: opening(changes) })).toEqual([
				`opening.${expected}`,
			]);
		});
	});
});

describe("edit (BR-F06-03)", () => {
	test.each<Body>([
		{ name: "Trip" },
		{ targetMinor: 1, currency: "INR" },
		{ targetDate: "2027-01-01" },
		{ targetDate: null },
		{ icon: "car" },
		{ color: "pink" },
		{
			name: "Trip",
			targetMinor: 5,
			currency: "INR",
			targetDate: null,
			icon: "car",
			color: "pink",
		},
	])("takes %j", (body) => {
		expect(goalEditSchema.parse(body)).toEqual(body);
	});

	test.each<[string, Body, string[]]>([
		["nothing", {}, [": Send at least one change."]],
		["a currency alone", { currency: "INR" }, [": Send at least one change."]],
		[
			"a target without its currency",
			{ targetMinor: 5 },
			["currency: Send the currency with the amount."],
		],
		[
			"a target past the largest",
			{ targetMinor: maxMinor("INR") + 1, currency: "INR" },
			[`targetMinor: ${LARGEST}`],
		],
		["an empty name", { name: "" }, ["name: Name your Goal, like Vacation."]],
		["no name", { name: null }, ["name: Name your Goal, like Vacation."]],
		["no icon", { icon: null }, ["icon: Choose an icon."]],
		["an id", { name: "a", id: id(1) }, [`id: ${SYSTEM}`]],
		[
			"the creation time",
			{ name: "a", createdAt: AT },
			["createdAt: The recording time can't change."],
		],
		["a version", { name: "a", version: 2 }, [`version: ${SYSTEM}`]],
	])("refuses %s", (_label, body, expected) => {
		expect(issues(goalEditSchema, body)).toEqual(expected);
	});
});

const takeOut = (changes: Body = {}) => ({
	withdrawalId: id(91),
	amountMinor: 200000,
	currency: "INR",
	occurredAt: AT,
	occurredOn: "2026-11-02",
	createdAt: AT,
	to: { kind: "unallocated" },
	...changes,
});
const expense = (changes: Body = {}) => ({
	kind: "expense",
	id: id(92),
	payee: "IndiGo",
	category: "travel",
	...changes,
});
const toGoal = (changes: Body = {}) => ({
	kind: "goal",
	id: id(93),
	goalId: id(2),
	...changes,
});

/** What a take-out's fields are refused for, whether alone or inside a state change. */
const TAKE_OUT_REFUSALS: [string, Body, string[]][] = [
	["0", { amountMinor: 0 }, [`amountMinor: ${ZERO}`]],
	[
		"an amount past the largest",
		{ amountMinor: maxMinor("INR") + 1 },
		[`amountMinor: ${LARGEST}`],
	],
	[
		"a day the time never has",
		{ occurredOn: "2026-10-31" },
		[`occurredOn: ${NOT_FIT}`],
	],
	[
		"a time with seconds",
		{ occurredAt: "2026-11-02T06:30:01.000Z" },
		["occurredAt: Use a time in whole minutes."],
	],
	[
		"an unknown destination",
		{ to: { kind: "bank" } },
		['to.kind: Send "unallocated", "expense" or "goal".'],
	],
	[
		"an expense with no payee",
		{ to: expense({ payee: "" }) },
		["to.payee: Enter who you paid, or who paid you."],
	],
	[
		"an income category",
		{ to: expense({ category: "salary" }) },
		["to.category: Choose a category."],
	],
	[
		"a payee over 80 characters",
		{ to: expense({ payee: "p".repeat(81) }) },
		["to.payee: Use 80 characters or fewer."],
	],
	["no Goal", { to: toGoal({ goalId: "" }) }, ["to.goalId: Choose a Goal."]],
	[
		"one id for the withdrawal and the expense",
		{ to: expense({ id: id(91) }) },
		[`to.id: ${IDS}`],
	],
	[
		"one id for the withdrawal and the contribution, in capitals",
		{ to: toGoal({ id: id(91).toUpperCase() }) },
		[`to.id: ${IDS}`],
	],
];

describe("take out (BR-F06-25)", () => {
	test.each([{ kind: "unallocated" }, expense(), toGoal()])(
		"takes $kind",
		(to) => {
			expect(goalTakeOutSchema.parse(takeOut({ to }))).toEqual(
				takeOut({ to }),
			);
		},
	);

	test.each(TAKE_OUT_REFUSALS)("refuses %s", (_label, changes, expected) => {
		expect(issues(goalTakeOutSchema, takeOut(changes))).toEqual(expected);
	});

	test.each(Object.keys(takeOut()))("needs %s", (field) => {
		const found = issues(goalTakeOutSchema, without(takeOut(), field));
		expect(found.length).toBeGreaterThan(0);
		expect(found[0]).toMatch(new RegExp(`^${field}`));
	});

	test("refuses fields of another destination, a note and a source", () => {
		for (const changes of [
			{ to: { kind: "unallocated", id: id(92) } },
			{ to: { ...expense(), goalId: id(2) } },
			{ note: "x" },
			{ source: "manual" },
		])
			expect(issues(goalTakeOutSchema, takeOut(changes))).toHaveLength(1);
	});
});

describe("a state change (BR-F06-10, BR-F06-43)", () => {
	const change = (changes: Body = {}) => ({
		state: "archived",
		changedAt: AT,
		...changes,
	});
	const money = (changes: Body = {}) => ({
		kind: "take-out",
		...takeOut(changes),
	});

	test("no money and keep are the same: nothing moves", () => {
		const kept = { state: "archived", changedAt: AT, takeOut: null };
		expect(goalStateSchema.parse(change())).toEqual(kept);
		expect(goalStateSchema.parse(change({ money: { kind: "keep" } }))).toEqual(
			kept,
		);
	});

	test.each(["completed", "archived"])("%s may take the money out", (state) => {
		const parsed = goalStateSchema.parse(
			change({ state, money: money({ to: expense() }) }),
		);
		expect(parsed.state).toBe(state);
		expect(parsed.takeOut).toMatchObject(takeOut({ to: expense() }));
	});

	test("Reopen takes no money, not even keep", () => {
		expect(
			goalStateSchema.parse(change({ state: "active" })).takeOut,
		).toBeNull();
		for (const sent of [{ kind: "keep" }, money()]) {
			expect(
				issues(goalStateSchema, change({ state: "active", money: sent })),
			).toEqual(["money: There is no money to move."]);
		}
	});

	test.each(TAKE_OUT_REFUSALS)(
		"refuses money with %s, naming the field inside it",
		(_label, changes, expected) => {
			expect(
				issues(goalStateSchema, change({ money: money(changes) })),
			).toEqual(expected.map((issue) => `money.${issue}`));
		},
	);

	test.each<[string, Body, string]>([
		[
			"an unknown state",
			{ state: "locked" },
			"state: Send active, completed or archived.",
		],
		[
			"no time",
			{ changedAt: undefined },
			"changedAt: Use an ISO date and time in UTC.",
		],
		[
			"an unknown kind of money",
			{ money: { kind: "give" } },
			'money.kind: Send "keep" or "take-out".',
		],
	])("refuses %s", (_label, changes, expected) => {
		expect(issues(goalStateSchema, change(changes))).toEqual([expected]);
	});

	test.each([
		["name", "Trip"],
		["targetMinor", 5],
		["currency", "INR"],
		["targetDate", null],
		["icon", "car"],
		["color", "pink"],
	])("refuses %s beside it", (field, value) => {
		expect(issues(goalStateSchema, change({ [field]: value }))).toEqual([
			`${field}: Send a state change on its own.`,
		]);
	});

	test("a body is a state change when it has any of its fields", () => {
		for (const body of [
			{ state: "active" },
			{ changedAt: AT },
			{ money: null },
			{ name: "Trip", state: "active" },
		])
			expect(isStateChange(body)).toBe(true);
		for (const body of [{}, { name: "state" }, null, undefined, "state", 5, []])
			expect(isStateChange(body)).toBe(false);
	});
});

describe("share out (BR-F06-26, AC-F06-20)", () => {
	const item = (n: number, changes: Body = {}) => ({
		id: id(100 + n),
		goalId: id(n),
		amountMinor: 500000,
		...changes,
	});
	const share = (items: unknown, changes: Body = {}) => ({
		items,
		currency: "INR",
		occurredAt: AT,
		occurredOn: "2026-11-02",
		createdAt: AT,
		...changes,
	});
	const many = (count: number) =>
		Array.from({ length: count }, (_, index) => item(index + 1));

	test("takes 1 to 50 Goals", () => {
		for (const count of [1, 2, 50])
			expect(goalShareSchema.parse(share(many(count)))).toEqual(
				share(many(count)),
			);
	});

	test("refuses none, 51, and what is not a list", () => {
		expect(issues(goalShareSchema, share([]))).toEqual([
			"items: Choose at least one Goal.",
		]);
		expect(issues(goalShareSchema, share(many(51)))).toEqual([
			"items: Choose at most 50 Goals.",
		]);
		for (const items of [null, undefined, {}, "x"])
			expect(issues(goalShareSchema, share(items))).toEqual([
				"items: Choose at least one Goal.",
			]);
	});

	test("refuses a Goal or an id used twice, at the later one", () => {
		expect(
			issues(goalShareSchema, share([item(1), item(2, { goalId: id(1) })])),
		).toEqual(["items.1.goalId: Each Goal can be used once."]);
		expect(
			issues(
				goalShareSchema,
				share([item(1), item(2), item(3, { id: id(101).toUpperCase() })]),
			),
		).toEqual([`items.2.id: ${IDS}`]);
	});

	test("names the item whose amount is refused", () => {
		expect(
			issues(goalShareSchema, share([item(1), item(2, { amountMinor: 0 })])),
		).toEqual([`items.1.amountMinor: ${ZERO}`]);
		expect(
			issues(
				goalShareSchema,
				share([
					item(1, { amountMinor: maxMinor("INR") + 1 }),
					item(2, { amountMinor: maxMinor("INR") }),
				]),
			),
		).toEqual([`items.0.amountMinor: ${LARGEST}`]);
	});

	test("judges its one date once", () => {
		expect(
			issues(goalShareSchema, share(many(3), { occurredOn: "2026-11-05" })),
		).toEqual([`occurredOn: ${NOT_FIT}`]);
	});
});

describe("undo (BR-F06-32)", () => {
	const row = (n: number, version: unknown = 1) => ({ id: id(n), version });
	const ACTIVE = {
		state: "active",
		completedAt: null,
		completedMinor: null,
		archivedAt: null,
	};
	const COMPLETED = {
		...ACTIVE,
		state: "completed",
		completedAt: AT,
		completedMinor: 3000000,
	};
	const ARCHIVED = { ...ACTIVE, state: "archived", archivedAt: AT };
	const undo = (transactions: unknown, previous?: unknown) => ({
		transactions,
		goal: previous === undefined ? null : { id: id(1), version: 2, previous },
	});

	test.each<[string, unknown]>([
		["money alone", undo([row(1), row(2)])],
		["Complete or Archive", undo([row(1)], ACTIVE)],
		["Reopen of a completed Goal", undo([], COMPLETED)],
		["Reopen of an archived Goal", undo([], ARCHIVED)],
		["an edit", undo([], { name: "Trip", targetDate: "2020-01-01" })],
		["an edit of the target", undo([], { targetMinor: 5, currency: "INR" })],
		["a create", undo([], null)],
		["a create with its opening amount", undo([row(1)], null)],
		[
			"a completed amount past the largest single one, being a sum",
			undo([], { ...COMPLETED, completedMinor: Number.MAX_SAFE_INTEGER }),
		],
	])("takes %s", (_label, body) => {
		expect(goalUndoSchema.parse(body)).toEqual(body);
	});

	test("takes 50 rows and refuses 51", () => {
		const rows = (count: number) =>
			Array.from({ length: count }, (_, n) => row(n + 1));
		expect(issues(goalUndoSchema, undo(rows(50)))).toEqual([]);
		expect(issues(goalUndoSchema, undo(rows(51)))).toEqual([
			"transactions: Send at most 50 Transactions.",
		]);
	});

	test.each<[string, unknown, string]>([
		["nothing at all", undo([]), ": Send what to undo."],
		["a row twice", undo([row(1), row(1)]), `transactions.1.id: ${IDS}`],
		[
			"a create with two rows",
			undo([row(1), row(2)], null),
			"transactions: Send only the opening amount.",
		],
		[
			"version 0",
			undo([row(1, 0)]),
			"transactions.0.version: Send the version as a whole number from 1.",
		],
		[
			"a version as text",
			undo([row(1, "1")]),
			"transactions.0.version: Send the version as a whole number from 1.",
		],
		[
			"half a version",
			undo([row(1, 1.5)]),
			"transactions.0.version: Send the version as a whole number from 1.",
		],
		["no list", undo(null), "transactions: Send a list."],
	])("refuses %s", (_label, body, expected) => {
		expect(issues(goalUndoSchema, body)).toEqual([expected]);
	});

	test.each<[string, unknown]>([
		["active with a completion time", { ...ACTIVE, completedAt: AT }],
		["active with an amount", { ...ACTIVE, completedMinor: 5 }],
		["active with an archive time", { ...ACTIVE, archivedAt: AT }],
		["completed without its time", { ...COMPLETED, completedAt: null }],
		["completed without its amount", { ...COMPLETED, completedMinor: null }],
		["completed with an archive time", { ...COMPLETED, archivedAt: AT }],
		["completed with an amount of 0", { ...COMPLETED, completedMinor: 0 }],
		["archived without its time", { ...ARCHIVED, archivedAt: null }],
		["archived with an amount", { ...ARCHIVED, completedMinor: 5 }],
		["a state alone", { state: "active" }],
		["an unknown state", { ...ACTIVE, state: "locked" }],
		["a state with a name", { ...ACTIVE, name: "Trip" }],
		["no value", {}],
		["a target without its currency", { targetMinor: 5 }],
		["a bad icon", { icon: "home" }],
		["text", "active"],
	])("refuses earlier values of %s, at goal.previous", (_label, previous) => {
		const found = issues(goalUndoSchema, undo([], previous));
		expect(found.length).toBeGreaterThan(0);
		for (const issue of found) expect(issue).toMatch(/^goal\.previous/);
	});

	// BR-F06-32: refused on that field of `goal.previous`.
	test.each<[string, unknown, string]>([
		[
			"an amount past what can be read (MON-6)",
			{ ...COMPLETED, completedMinor: Number.MAX_SAFE_INTEGER + 1 },
			"completedMinor: Send the amount as a whole number of minor units.",
		],
		[
			"a time that is none",
			{ ...ARCHIVED, archivedAt: "yesterday" },
			"archivedAt: ",
		],
		["an empty name", { name: " " }, "name: Name your Goal, like Vacation."],
		[
			"a target without its currency",
			{ targetMinor: 5 },
			"currency: Send the currency with the amount.",
		],
	])("names the field of earlier values with %s", (_label, previous, expected) => {
		const found = issues(goalUndoSchema, undo([], previous));
		expect(found).toHaveLength(1);
		expect(found[0]).toContain(`goal.previous.${expected}`);
	});

	test("needs both fields", () => {
		expect(issues(goalUndoSchema, { transactions: [row(1)] })).toHaveLength(1);
		expect(issues(goalUndoSchema, { goal: null })).toHaveLength(1);
	});
});

describe("the choice and the delete", () => {
	test("a choice is a list of ids; how many is judged with the limit", () => {
		expect(
			goalEditableSchema.parse({ goalIds: [id(1).toUpperCase(), id(2)] }),
		).toEqual({ goalIds: [id(1), id(2)] });
		expect(goalEditableSchema.parse({ goalIds: [] })).toEqual({ goalIds: [] });
		expect(issues(goalEditableSchema, { goalIds: "x" })).toEqual([
			"goalIds: Send a list.",
		]);
		expect(issues(goalEditableSchema, { goalIds: [id(1), "x"] })).toEqual([
			"goalIds.1: Choose a Goal.",
		]);
	});

	test("a delete sends nothing, or the flag with the count (D-692)", () => {
		expect(goalDeleteSchema.parse({})).toEqual({ withTransactions: false });
		expect(goalDeleteSchema.parse({ withTransactions: false })).toEqual({
			withTransactions: false,
		});
		const both = { withTransactions: true, count: 3 };
		expect(goalDeleteSchema.parse(both)).toEqual(both);
	});

	test.each<[string, Body, string]>([
		[
			"the flag without the count",
			{ withTransactions: true },
			"count: Send how many Transactions the Goal has.",
		],
		[
			"the count without the flag",
			{ count: 3 },
			"count: Send this with withTransactions.",
		],
		[
			"a count of 0",
			{ withTransactions: true, count: 0 },
			"count: Send how many Transactions the Goal has.",
		],
		[
			"half a Transaction",
			{ withTransactions: true, count: 1.5 },
			"count: Send how many Transactions the Goal has.",
		],
		[
			"a flag as text",
			{ withTransactions: "true", count: 1 },
			"withTransactions: Send true or false.",
		],
	])("a delete refuses %s", (_label, body, expected) => {
		expect(issues(goalDeleteSchema, body)).toEqual([expected]);
	});
});

describe("the target date's window (BR-F06-05, D-691, AC-F06-08)", () => {
	const PAST = "Choose a date after today.";
	const FAR = "Choose a date within 30 years.";
	test.each([
		[null, null],
		["2026-11-01", PAST],
		["2026-11-02", PAST],
		["2026-11-03", null],
		["2056-11-30", null],
		["2056-12-01", FAR],
		["9999-12-31", FAR],
	])("%s, asked on 2 November 2026", (date, expected) => {
		expect(targetDateIssue(date, "2026-11-02")).toBe(expected);
	});

	test("reaches the end of the last month, leap years included", () => {
		expect(targetDateMax("2026-11-02")).toBe("2056-11-30");
		expect(targetDateMax("2026-01-31")).toBe("2056-01-31");
		expect(targetDateMax("2026-02-28")).toBe("2056-02-29");
	});
});

describe("a create's windows (BR-F06-01, BR-P2-20)", () => {
	const MINUTE = 60_000;
	const windows = (changes: {
		idTime?: number;
		createdAt?: number;
		targetDate?: string;
	}) =>
		goalWindowIssues(
			{
				id: uuidV7(NOW.getTime() + (changes.idTime ?? 0)),
				createdAt: new Date(
					NOW.getTime() + (changes.createdAt ?? 0),
				).toISOString(),
				targetDate: changes.targetDate ?? null,
			},
			{ now: NOW, today: "2026-11-02" },
		).map((issue) => `${issue.path.join(".")}: ${issue.message}`);

	test("takes an id and a time up to 5 minutes ahead, and any time ago", () => {
		expect(windows({})).toEqual([]);
		expect(windows({ idTime: 5 * MINUTE, createdAt: 5 * MINUTE })).toEqual([]);
		expect(windows({ createdAt: -400 * 24 * 60 * MINUTE })).toEqual([]);
	});

	test("refuses each a millisecond later, and a bad date, all at once", () => {
		expect(
			windows({
				idTime: 5 * MINUTE + 1,
				createdAt: 5 * MINUTE + 1,
				targetDate: "2026-11-02",
			}),
		).toEqual([
			"id: This item's time is in the future. Check your device's clock.",
			"createdAt: The recording time can't be in the future.",
			"targetDate: Choose a date after today.",
		]);
	});
});

// A malformed body must be refused, never crash a check that reads a field that failed.
describe("nothing a client sends makes a schema throw", () => {
	const JUNK = [
		null,
		undefined,
		0,
		-1,
		1.5,
		Number.NaN,
		"",
		"x",
		true,
		[],
		[null],
		[[]],
		{},
		{ kind: null },
		{ id: 5 },
	];
	const BODIES: [string, z.ZodType, Body][] = [
		["create", goalCreateSchema, create({ opening: opening() })],
		[
			"edit",
			goalEditSchema,
			{ ...without(create(), "createdAt"), id: undefined },
		],
		["take-out", goalTakeOutSchema, takeOut({ to: expense() })],
		[
			"state",
			goalStateSchema,
			{
				state: "archived",
				changedAt: AT,
				money: { kind: "take-out", ...takeOut({ to: toGoal() }) },
			},
		],
		[
			"share",
			goalShareSchema,
			{
				items: [{ id: id(1), goalId: id(2), amountMinor: 5 }],
				currency: "INR",
				occurredAt: AT,
				occurredOn: "2026-11-02",
				createdAt: AT,
			},
		],
		[
			"undo",
			goalUndoSchema,
			{
				transactions: [{ id: id(1), version: 1 }],
				goal: { id: id(1), version: 1, previous: { name: "a" } },
			},
		],
		["editable", goalEditableSchema, { goalIds: [id(1)] }],
		["delete", goalDeleteSchema, { withTransactions: true, count: 1 }],
	];

	/** `body` with each value at any depth replaced by each piece of junk. */
	function* broken(value: unknown): Generator<unknown> {
		yield* JUNK;
		if (typeof value !== "object" || value === null) return;
		for (const [key, child] of Object.entries(value)) {
			for (const bad of broken(child)) {
				if (Array.isArray(value)) {
					const copy = [...value];
					copy[Number(key)] = bad;
					yield copy;
				} else yield { ...value, [key]: bad };
			}
		}
	}

	test.each(BODIES)("%s", (_label, schema, body) => {
		let tried = 0;
		for (const bad of broken(body)) {
			expect(() => schema.safeParse(bad), JSON.stringify(bad)).not.toThrow();
			tried++;
		}
		expect(tried).toBeGreaterThan(JUNK.length);
	});
});
