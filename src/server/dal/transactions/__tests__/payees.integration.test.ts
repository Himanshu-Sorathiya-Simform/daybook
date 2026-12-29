import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { GOLDEN_NOW } from "../../../../../seed/golden";
import { loadGolden, type LoadedGolden } from "../../../../../seed/load-golden";
import { payeeMatches } from "@/lib/transactions/payees";
import { runtimePool } from "../../../db/pools";
import { createUser } from "../../../db/__tests__/private-rows";
import { parseOwnerEnv } from "../../../env";
import { listPayees, payeeHistory } from "../payees";
import { addExpense, asUser, goldenContext } from "./helpers";

/** `listPayees` and `payeeHistory` (BR-F03-44, BR-F03-61, BR-F03-62) on golden's rows,
 * through the runtime role and RLS. Rows a test adds roll back. */

let owner: Client;
let golden: LoadedGolden;
let empty: string;
let other: LoadedGolden;

beforeAll(async () => {
	owner = new Client({
		connectionString: parseOwnerEnv(process.env).DATABASE_URL_OWNER,
	});
	await owner.connect();
	golden = await loadGolden(owner, await createUser(owner, "payees"));
	// A user with no rows of their own, for the matching mirror.
	empty = await createUser(owner, "payees-empty");
	other = await loadGolden(owner, await createUser(owner, "payees-other"));
});

afterAll(async () => {
	await owner?.query(`DELETE FROM auth."user" WHERE id = ANY($1)`, [
		[golden?.userId, empty, other?.userId].filter(Boolean),
	]);
	await owner?.end();
	await runtimePool().end();
});

const ctx = () => goldenContext(golden.userId);

describe("the list (BR-F03-44)", () => {
	// golden: the Transactions table, every row with a payee within 365 days of 2 November. Order: count,
	// then last use, then key.
	test("groups by payee, ordered by count then last use, with the newest row's details", async () => {
		const { result, statements } = await asUser(golden.userId, (tx) =>
			listPayees(tx, ctx()),
		);
		expect(statements).toBe(1);
		expect(result.items).toEqual([
			{
				payee: "Swiggy",
				count: 4,
				lastUsedOn: "2026-11-01",
				lastType: "expense",
				lastCategory: "food",
				lastExpense: { amountMinor: 42000, category: "food" },
			},
			{
				payee: "Sunrise Apartments",
				count: 3,
				lastUsedOn: "2026-11-01",
				lastType: "expense",
				lastCategory: "housing",
				lastExpense: { amountMinor: 1800000, category: "housing" },
			},
			{
				payee: "BigBasket",
				count: 2,
				lastUsedOn: "2026-10-14",
				lastType: "expense",
				lastCategory: "food",
				lastExpense: { amountMinor: 290000, category: "food" },
			},
			// golden #18, Croma's refund, is newer than its expense #17.
			{
				payee: "Croma",
				count: 2,
				lastUsedOn: "2026-10-09",
				lastType: "refund",
				lastCategory: "shopping",
				lastExpense: { amountMinor: 450000, category: "shopping" },
			},
			{
				payee: "Netflix",
				count: 2,
				lastUsedOn: "2026-10-05",
				lastType: "expense",
				lastCategory: "entertainment",
				lastExpense: { amountMinor: 64900, category: "entertainment" },
			},
			{
				payee: "Acme Corp",
				count: 2,
				lastUsedOn: "2026-10-01",
				lastType: "income",
				lastCategory: "salary",
				lastExpense: null,
			},
			{
				payee: "Amazon Prime",
				count: 1,
				lastUsedOn: "2026-10-12",
				lastType: "expense",
				lastCategory: "entertainment",
				lastExpense: { amountMinor: 149900, category: "entertainment" },
			},
			{
				payee: "Indian Oil",
				count: 1,
				lastUsedOn: "2026-10-11",
				lastType: "expense",
				lastCategory: "transportation",
				lastExpense: { amountMinor: 180000, category: "transportation" },
			},
			{
				payee: "Zomato",
				count: 1,
				lastUsedOn: "2026-10-04",
				lastType: "expense",
				lastCategory: "food",
				lastExpense: { amountMinor: 230000, category: "food" },
			},
			{
				payee: "Studio Nine",
				count: 1,
				lastUsedOn: "2026-09-25",
				lastType: "income",
				lastCategory: "freelance",
				lastExpense: null,
			},
			{
				payee: "Uber",
				count: 1,
				lastUsedOn: "2026-09-20",
				lastType: "expense",
				lastCategory: "transportation",
				lastExpense: { amountMinor: 45000, category: "transportation" },
			},
			{
				payee: "Cult Gym",
				count: 1,
				lastUsedOn: "2026-09-10",
				lastType: "expense",
				lastCategory: "health",
				lastExpense: { amountMinor: 150000, category: "health" },
			},
			{
				payee: "Myntra",
				count: 1,
				lastUsedOn: "2026-09-08",
				lastType: "expense",
				lastCategory: "shopping",
				lastExpense: { amountMinor: 240000, category: "shopping" },
			},
		]);
	});

	// AC-F03-44, D-451; golden: #26, #18/#17, #16, #2/#13.
	test("lastExpense is each payee's newest expense: never a refund or income row", async () => {
		const { result } = await asUser(golden.userId, (tx) =>
			listPayees(tx, ctx()),
		);
		const last = (payee: string) =>
			result.items.find((item) => item.payee === payee)?.lastExpense;
		// Swiggy's newest row, #26 (1 Nov, 420.00), is an expense; #25 is older.
		expect(last("Swiggy")).toEqual({ amountMinor: 42000, category: "food" });
		// Croma's newest row is the refund #18, so its last expense is #17 (4,500.00).
		expect(last("Croma")).toEqual({ amountMinor: 450000, category: "shopping" });
		// Netflix's rows are charges: a charge is an expense.
		expect(last("Netflix")).toEqual({
			amountMinor: 64900,
			category: "entertainment",
		});
		// Payees with income only have none.
		expect(last("Acme Corp")).toBeNull();
		expect(last("Studio Nine")).toBeNull();
	});

	// AC-F03-44, D-451
	test("lastExpense follows the date, then the time, then the id, of the newest expense", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			// Later date wins over a later time on an earlier date.
			await addExpense(tx, golden.userId, {
				payee: "By Date",
				amountMinor: 111,
				occurredOn: "2026-10-30",
				occurredAt: "2026-10-30T10:00:00Z",
			});
			await addExpense(tx, golden.userId, {
				payee: "By Date",
				amountMinor: 222,
				occurredOn: "2026-10-31",
				occurredAt: "2026-10-31T01:00:00Z",
			});
			// The same day: the later time wins, whatever the insert order.
			await addExpense(tx, golden.userId, {
				payee: "By Time",
				amountMinor: 333,
				occurredOn: "2026-10-31",
				occurredAt: "2026-10-31T09:00:00Z",
			});
			await addExpense(tx, golden.userId, {
				payee: "By Time",
				amountMinor: 444,
				occurredOn: "2026-10-31",
				occurredAt: "2026-10-31T03:00:00Z",
			});
			// The same instant: the larger id wins.
			await addExpense(tx, golden.userId, {
				id: "00000000-0000-4000-8000-000000000002",
				payee: "By Id",
				amountMinor: 555,
				occurredOn: "2026-10-31",
				occurredAt: "2026-10-31T05:00:00Z",
			});
			await addExpense(tx, golden.userId, {
				id: "00000000-0000-4000-8000-000000000001",
				payee: "By Id",
				amountMinor: 666,
				occurredOn: "2026-10-31",
				occurredAt: "2026-10-31T05:00:00Z",
			});
			return listPayees(tx, ctx());
		});
		const amount = (payee: string) =>
			result.items.find((item) => item.payee === payee)?.lastExpense
				?.amountMinor;
		expect(amount("By Date")).toBe(222);
		expect(amount("By Time")).toBe(333);
		expect(amount("By Id")).toBe(555);
	});

	// AC-F03-44, D-451: lastCategory is the newest row's, lastExpense's the newest expense's.
	test("lastExpense keeps its own category when a newer refund or income row has another", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Mixed",
				amountMinor: 700,
				occurredOn: "2026-10-30",
				category: "food",
			});
			await addExpense(tx, golden.userId, {
				payee: "Mixed",
				amountMinor: 900,
				occurredOn: "2026-11-01",
				category: "shopping",
				type: "refund",
			});
			await addExpense(tx, golden.userId, {
				payee: "Mixed",
				amountMinor: 1100,
				occurredOn: "2026-11-02",
				category: "salary",
				type: "income",
			});
			return listPayees(tx, ctx());
		});
		expect(result.items.find((item) => item.payee === "Mixed")).toMatchObject({
			count: 3,
			lastType: "income",
			lastCategory: "salary",
			lastExpense: { amountMinor: 700, category: "food" },
		});
	});

	// AC-F03-44, D-451: the window is the same 365 days as the payee's other fields.
	test("lastExpense is null when the payee's only expense is older than the window", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Lapsed",
				amountMinor: 800,
				occurredOn: "2025-11-02",
			});
			await addExpense(tx, golden.userId, {
				payee: "Lapsed",
				amountMinor: 50,
				occurredOn: "2026-10-30",
				type: "refund",
			});
			await addExpense(tx, golden.userId, {
				payee: "Edge",
				amountMinor: 810,
				occurredOn: "2025-11-03",
			});
			return listPayees(tx, ctx());
		});
		const find = (payee: string) =>
			result.items.find((item) => item.payee === payee);
		expect(find("Lapsed")?.lastExpense).toBeNull();
		// The window's first day still counts.
		expect(find("Edge")?.lastExpense).toEqual({
			amountMinor: 810,
			category: "food",
		});
	});

	// AC-F03-21, D-451: the spelling and the expense come from the same newest row.
	test("lastExpense follows the case-folded group's newest expense", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "swiggy",
				amountMinor: 999,
				occurredOn: "2026-11-02",
				category: "shopping",
			});
			return listPayees(tx, ctx());
		});
		expect(result.items[0]).toMatchObject({
			payee: "swiggy",
			lastExpense: { amountMinor: 999, category: "shopping" },
		});
	});

	// AC-F03-44, D-451, MON-6: an amount past 2^31 comes back as a number, not a string.
	test("lastExpense reads a large amount exactly", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Big Spender",
				amountMinor: 99_999_999_999,
				occurredOn: "2026-11-02",
			});
			return listPayees(tx, ctx());
		});
		expect(
			result.items.find((item) => item.payee === "Big Spender")?.lastExpense,
		).toEqual({ amountMinor: 99_999_999_999, category: "food" });
	});

	// AC-F03-44; golden: section 5's category counts.
	test("carries categories: section 5's counts, by count then key", async () => {
		const { result } = await asUser(golden.userId, (tx) =>
			listPayees(tx, ctx()),
		);
		expect(result.categories).toEqual([
			{ key: "food", count: 7 },
			{ key: "entertainment", count: 3 },
			{ key: "housing", count: 3 },
			{ key: "shopping", count: 3 },
			{ key: "salary", count: 2 },
			{ key: "transportation", count: 2 },
			{ key: "freelance", count: 1 },
			{ key: "health", count: 1 },
		]);
	});

	// AC-F03-21: case folding beyond ASCII, as Postgres's lower() folds (D-497).
	test("groups ÜMIT and ümit into one, shown in the newest spelling", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "ÜMIT",
				amountMinor: 100,
				occurredOn: "2026-10-30",
			});
			await addExpense(tx, golden.userId, {
				payee: "ümit",
				amountMinor: 100,
				occurredOn: "2026-11-02",
			});
			return listPayees(tx, ctx());
		});
		const umit = result.items.filter(
			({ payee }) => payee.toLowerCase() === "ümit",
		);
		expect(umit).toEqual([
			expect.objectContaining({
				payee: "ümit",
				count: 2,
				lastUsedOn: "2026-11-02",
			}),
		]);
	});

	// AC-F03-21
	test("groups swiggy and Swiggy into one, shown in the newest spelling", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "swiggy",
				amountMinor: 100,
				occurredOn: "2026-11-02",
			});
			return listPayees(tx, ctx());
		});
		expect(result.items[0]).toMatchObject({
			payee: "swiggy",
			count: 5,
			lastUsedOn: "2026-11-02",
		});
		expect(
			result.items.filter(({ payee }) => payee.toLowerCase() === "swiggy"),
		).toHaveLength(1);
	});

	// AC-F03-21 in Los Angeles, where the golden clock's today is still 1 November (the day its
	// clocks go back), so the window runs from 2 November 2025.
	test("in Los Angeles the window ends on its own today", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Too Old",
				amountMinor: 100,
				occurredOn: "2025-11-01",
			});
			await addExpense(tx, golden.userId, {
				payee: "Just In",
				amountMinor: 100,
				occurredOn: "2025-11-02",
			});
			return listPayees(tx, {
				...goldenContext(golden.userId, { timezone: "America/Los_Angeles" }),
				today: "2026-11-01",
			});
		});
		const names = result.items.map(({ payee }) => payee);
		expect(names).toContain("Just In");
		expect(names).not.toContain("Too Old");
	});

	// AC-F03-21: the window runs from 3 November 2025 to 2 November 2026.
	test("ignores rows older than 365 days, and keeps the first day of the window", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Too Old",
				amountMinor: 100,
				occurredOn: "2025-11-02",
			});
			await addExpense(tx, golden.userId, {
				payee: "Just In",
				amountMinor: 100,
				occurredOn: "2025-11-03",
			});
			return listPayees(tx, ctx());
		});
		const names = result.items.map(({ payee }) => payee);
		expect(names).toContain("Just In");
		expect(names).not.toContain("Too Old");
		expect(result.categories?.find(({ key }) => key === "food")?.count).toBe(8);
	});

	// AC-F03-21
	test("returns at most 200 payees", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			// One statement for all 201: a round trip each would take too long.
			await tx.execute(
				sql`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type, amount_minor,
				   occurred_at, occurred_on, category, payee, source, version)
				 SELECT gen_random_uuid(), ${golden.userId}, ${GOLDEN_NOW}, ${GOLDEN_NOW}, 'expense', 100,
				        '2026-06-01T06:30:00Z', '2026-06-01', 'food', 'Payee ' || n, 'manual', 1
				 FROM generate_series(1, 201) AS n`,
			);
			return listPayees(tx, ctx());
		});
		expect(result.items).toHaveLength(200);
		// The golden payees, with the most rows or the latest use, stay.
		expect(result.items[0]?.payee).toBe("Swiggy");
	});

	test("breaks a tie in count and last use by key", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			for (const payee of ["Zeta", "Alpha", "Ümit"]) {
				await addExpense(tx, golden.userId, {
					payee,
					amountMinor: 100,
					occurredOn: "2026-11-02",
				});
			}
			return listPayees(tx, ctx());
		});
		// One row each, used today: the newest of the single-row payees, after the six with more.
		expect(result.items.slice(6, 9).map(({ payee }) => payee)).toEqual([
			"Alpha",
			"Zeta",
			"Ümit",
		]);
	});
});

describe("the search (BR-F03-61)", () => {
	const search = (q: string) =>
		asUser(golden.userId, (tx) => listPayees(tx, ctx(), { q }));

	// AC-F03-44
	test.each([
		["apart", ["Sunrise Apartments"]],
		["o", ["Indian Oil"]],
		["rise", []],
		["SWIG", ["Swiggy"]],
		["c", ["Croma", "Acme Corp", "Cult Gym"]],
	])("q=%s finds %j", async (q, payees) => {
		const { result } = await search(q);
		expect(result.items.map(({ payee }) => payee)).toEqual(payees);
	});

	// AC-F03-44
	test("answers in the list's item shape, without categories", async () => {
		const { result } = await search("apart");
		expect(result).toEqual({
			items: [
				{
					payee: "Sunrise Apartments",
					count: 3,
					lastUsedOn: "2026-11-01",
					lastType: "expense",
					lastCategory: "housing",
					lastExpense: { amountMinor: 1800000, category: "housing" },
				},
			],
		});
	});

	// AC-F03-44, D-451: a search answers lastExpense too, null for a payee with none.
	test("a search carries lastExpense, null for income only", async () => {
		const { result } = await search("acme");
		expect(result.items).toEqual([
			{
				payee: "Acme Corp",
				count: 2,
				lastUsedOn: "2026-10-01",
				lastType: "income",
				lastCategory: "salary",
				lastExpense: null,
			},
		]);
	});

	// AC-F03-44
	test("answers at most 8 payees", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			for (let n = 0; n < 10; n += 1) {
				await addExpense(tx, golden.userId, {
					payee: `Test ${n}`,
					amountMinor: 100,
					occurredOn: "2026-11-02",
				});
			}
			return listPayees(tx, ctx(), { q: "test" });
		});
		expect(result.items).toHaveLength(8);
	});

	// AC-F03-44
	test("q=% matches only a payee with a literal %", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "% Club",
				amountMinor: 100,
				occurredOn: "2026-11-02",
			});
			return listPayees(tx, ctx(), { q: "%" });
		});
		expect(result.items.map(({ payee }) => payee)).toEqual(["% Club"]);
	});

	test("keeps to the 365-day window", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Ancient",
				amountMinor: 100,
				occurredOn: "2024-01-01",
			});
			return listPayees(tx, ctx(), { q: "anc" });
		});
		expect(result.items).toEqual([]);
	});

	// BR-F03-61: the server's match mirrors payeeMatches, which the device uses.
	test("agrees with payeeMatches on every payee and query", async () => {
		const payees = [
			"Sunrise Apartments",
			"Indian Oil",
			"CAFÉ Ümit",
			"café",
			"Big  Basket",
			"Big-Basket",
			"a_b c",
			"axb",
			"100% Pure",
			"% Club",
			"back\\slash",
			"Zeta",
			// B9, D-497: where JavaScript's `toLowerCase` and Postgres's `lower()` differ.
			"İstanbul Kebab",
			"Big İstanbul",
			"ΟΔΟΣ",
			"οδος",
		];
		const queries = [
			"s",
			"su",
			"apart",
			"o",
			"caf",
			"ümit",
			"ÜMIT",
			"b",
			"bas",
			"basket",
			"_",
			"a_",
			"%",
			"pure",
			"100",
			"c",
			"\\",
			"k\\s",
			"zeta",
			"zetas",
			"big b",
			"x",
			"ist",
			"İST",
			"οδοσ",
			"ΟΔΟΣ",
			"οδος",
		];
		const { result } = await asUser(empty, async (tx) => {
			for (const payee of payees) {
				await addExpense(tx, empty, {
					payee,
					amountMinor: 100,
					occurredOn: "2026-11-02",
				});
			}
			const found: Record<string, string[]> = {};
			for (const q of queries) {
				const { items } = await listPayees(tx, goldenContext(empty), { q });
				found[q] = items.map(({ payee }) => payee).sort();
			}
			return found;
		});
		const expected = Object.fromEntries(
			queries.map((q) => [
				q,
				payees.filter((payee) => payeeMatches(payee, q)).sort(),
			]),
		);
		expect(result).toEqual(expected);
		// No query matches more than the 8 a search returns, so the comparison is complete.
		expect(
			Math.max(...Object.values(expected).map((list) => list.length)),
		).toBeLessThanOrEqual(8);
	});
});

describe("history (BR-F03-62)", () => {
	const history = (payee: string, months: number) =>
		asUser(golden.userId, (tx) => payeeHistory(tx, ctx(), payee, months));

	// AC-F03-43; golden: section 5's payee history table. Three months before 2 November is
	// 2 August; one month before is 2 October.
	test.each([
		["Swiggy", 3, { count: 4, inMinor: 0, outMinor: 329000, usualDay: 3 }],
		["Swiggy", 1, { count: 3, inMinor: 0, outMinor: 144000, usualDay: 19 }],
		["Acme Corp", 3, { count: 2, inMinor: 17000000, outMinor: 0, usualDay: 1 }],
	])("%s over %i months matches section 5", async (payee, months, expected) => {
		const { result, statements } = await history(payee, months);
		expect(result).toEqual(expected);
		expect(statements).toBe(1);
	});

	// AC-F03-43
	test("swiggy answers the same as Swiggy", async () => {
		expect((await history("swiggy", 3)).result).toEqual(
			(await history("Swiggy", 3)).result,
		);
	});

	// AC-F03-43
	test("a payee with no rows answers zeros and a null usualDay", async () => {
		expect((await history("Nobody", 3)).result).toEqual({
			count: 0,
			inMinor: 0,
			outMinor: 0,
			usualDay: null,
		});
	});

	// golden #19: Indian Oil's one row, on 11 October.
	test("one row has a count but no usual day", async () => {
		expect((await history("Indian Oil", 3)).result).toEqual({
			count: 1,
			inMinor: 0,
			outMinor: 180000,
			usualDay: null,
		});
	});

	// golden #17 and #18: Croma's expense of 4,500.00 on 7 October and refund of 1,500.00 on
	// 9 October. Out nets them; the lower middle of days 7 and 9 is 7.
	test("Out is expenses minus refunds, and an even count takes the lower middle day", async () => {
		expect((await history("Croma", 3)).result).toEqual({
			count: 2,
			inMinor: 0,
			outMinor: 300000,
			usualDay: 7,
		});
	});

	// AC-F03-43 in Los Angeles: its today on the golden clock is 1 November, so 3 months start on
	// 1 August, a day earlier than in India.
	test("in Los Angeles the 3 months end on its own today", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Swiggy",
				amountMinor: 10000,
				occurredOn: "2026-08-01",
			});
			await addExpense(tx, golden.userId, {
				payee: "Swiggy",
				amountMinor: 10000,
				occurredOn: "2026-07-31",
			});
			return payeeHistory(
				tx,
				{
					...goldenContext(golden.userId, {
						timezone: "America/Los_Angeles",
					}),
					today: "2026-11-01",
				},
				"Swiggy",
				3,
			);
		});
		// Section 5's four rows (3,290.00), and the one on 1 August.
		expect(result).toMatchObject({ count: 5, outMinor: 339000 });
	});

	// BR-F03-62: a day the earlier month lacks clamps to its last day, as date-fns does.
	test("3 months before 31 May start on 28 February", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			for (const occurredOn of ["2026-02-27", "2026-02-28", "2026-05-31"]) {
				await addExpense(tx, golden.userId, {
					payee: "Month End",
					amountMinor: 100,
					occurredOn,
				});
			}
			return payeeHistory(
				tx,
				{ ...ctx(), today: "2026-05-31" },
				"Month End",
				3,
			);
		});
		expect(result.count).toBe(2);
	});

	test("includes the window's first day and leaves out the day before it", async () => {
		const { result } = await asUser(golden.userId, async (tx) => {
			await addExpense(tx, golden.userId, {
				payee: "Edgecase",
				amountMinor: 100,
				occurredOn: "2026-10-02",
			});
			await addExpense(tx, golden.userId, {
				payee: "Edgecase",
				amountMinor: 100,
				occurredOn: "2026-10-01",
			});
			return payeeHistory(tx, ctx(), "Edgecase", 1);
		});
		expect(result.count).toBe(1);
	});
});

// T2: another user's payees never reach this user's list, search or history, and never change
// a count (SEC-2).
describe("another user's rows add nothing", () => {
	/** Adds rows for the other user, who also holds a golden copy: a new payee and more Swiggy,
	 * runs `fn`, then removes them, since they commit and later tests count the same rows. */
	async function withOtherRows<T>(fn: () => Promise<T>): Promise<T> {
		const ids: string[] = [];
		try {
			for (const [payee, amountMinor, type] of [
				["Zebra Zone", 123400, "expense"],
				["Swiggy", 555500, "expense"],
				["Swiggy", 100, "income"],
			] as const) {
				const { rows } = await owner.query<{ id: string }>(
					`INSERT INTO app.transactions (id, user_id, created_at, updated_at, type, amount_minor,
					   occurred_at, occurred_on, category, payee, source, version)
					 VALUES (gen_random_uuid(), $1, $2, $2, $3, $4, $2, '2026-11-02', $5, $6, 'manual', 1)
					 RETURNING id`,
					[
						other.userId,
						"2026-11-02T06:30:00Z",
						type,
						amountMinor,
						type === "income" ? "salary" : "food",
						payee,
					],
				);
				ids.push(rows[0]!.id);
			}
			return await fn();
		} finally {
			await owner.query(
				"DELETE FROM app.transactions WHERE id = ANY($1::uuid[])",
				[ids],
			);
		}
	}

	test("the list, the search and the history of this user are unchanged", async () => {
		const mine = () =>
			asUser(golden.userId, async (tx) => ({
				list: await listPayees(tx, ctx()),
				search: await listPayees(tx, ctx(), { q: "zebra" }),
				history: await payeeHistory(tx, ctx(), "Swiggy", 3),
			}));
		const before = (await mine()).result;
		const after = await withOtherRows(async () => (await mine()).result);
		expect(after).toEqual(before);
		expect(after.search.items).toEqual([]);
		// The other user's 5,555.00 Swiggy expense, newer than any of this user's, never shows.
		expect(
			after.list.items.find((item) => item.payee === "Swiggy")?.lastExpense,
		).toEqual({ amountMinor: 42000, category: "food" });
		expect(after.list.items.map((item) => item.payee)).not.toContain(
			"Zebra Zone",
		);
		expect(after.history).toMatchObject({
			count: 4,
			inMinor: 0,
			outMinor: 329000,
		});
	});

	test("the other user's own list counts their rows alone", async () => {
		const { result } = await withOtherRows(() =>
			asUser(other.userId, async (tx) => ({
				list: await listPayees(tx, goldenContext(other.userId)),
				history: await payeeHistory(
					tx,
					goldenContext(other.userId),
					"Swiggy",
					3,
				),
			})),
		);
		expect(result.list.items.map((item) => item.payee)).toContain("Zebra Zone");
		// Their golden Swiggy rows, and the two added: 4 + 2 over three months.
		expect(result.history).toMatchObject({
			count: 6,
			inMinor: 100,
			outMinor: 329000 + 555500,
		});
	});
});
