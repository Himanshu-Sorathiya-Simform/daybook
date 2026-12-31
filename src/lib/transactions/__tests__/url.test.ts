import { describe, expect, test } from "vitest";

import type { CurrencyCode } from "@/lib/currency";
import type { FilterParam } from "@/lib/transactions/model";
import {
	checkQuery,
	DEFAULT_LIST as SHARED_DEFAULT_LIST,
	readFilterParams,
	transactionsHref,
	writeFilterQuery,
	type ListParams,
	type TransactionFilter,
} from "@/lib/transactions/url";

const DEFAULT_LIST: ListParams = { sort: "date", dir: "desc", group: "day" };
const GOAL_ID = "0192f0c4-7a1e-7c3b-9d2a-5b8e1f0a1c01";

function read(query: string, currency: CurrencyCode = "INR") {
	return readFilterParams(new URLSearchParams(query), { currency });
}

/** The URL a page writes back after reading `query`, and the parameters it dropped. */
function normalize(query: string, currency: CurrencyCode = "INR") {
	const { filter, list, invalid } = read(query, currency);
	return { query: writeFilterQuery(filter, list, { currency }), invalid };
}

describe("normalizing a filter URL (BR-F03-33, BR-F03-34)", () => {
	// AC-F03-15
	test.each([
		[
			"dedupes a list and omits the default sort and direction",
			"cat=food,food&dir=desc&sort=date",
			"cat=food",
			[],
		],
		[
			"drops both dates when from is after to",
			"from=2026-10-31&to=2026-10-01",
			"",
			["from", "to"],
		],
	])("%s", (_name, search, query, invalid) => {
		expect(normalize(search)).toEqual({ query, invalid });
	});

	// AC-F03-15
	test("drops a short text search and keeps a short numeric one", () => {
		expect(normalize("q=ab")).toEqual({ query: "", invalid: ["q"] });
		expect(normalize("q=12")).toEqual({ query: "q=12", invalid: [] });
	});

	// AC-F03-15: the 3-character minimum counts code points, so 2 emoji (4 UTF-16 units) are
	// still too short, and 3 are enough.
	test("counts a search's characters as code points", () => {
		expect(normalize(`q=${encodeURIComponent("🍕🍕")}`)).toEqual({
			query: "",
			invalid: ["q"],
		});
		expect(normalize(`q=${encodeURIComponent("🍕🍕🍕")}`).invalid).toEqual([]);
	});

	test.each([
		["type=refund,expense&cat=shopping", "type=expense,refund&cat=shopping"],
		[
			"sort=amount&cat=shopping&type=refund",
			"type=refund&cat=shopping&sort=amount",
		],
		["cat=food,,shopping", "cat=food,shopping"],
		["cat=shopping,food,food", "cat=food,shopping"],
		["max=2000&min=500.5", "min=500.50&max=2000.00"],
		["min=500&max=500", "min=500.00&max=500.00"],
		["from=2026-10-01&to=2026-10-01", "from=2026-10-01&to=2026-10-01"],
		["from=2028-02-29&to=2028-03-01", "from=2028-02-29&to=2028-03-01"],
		["group=day", ""],
		["sort=amount&group=none", "sort=amount"],
		["sort=amount&group=payee", "sort=amount&group=payee"],
		["group=category", "group=category"],
		["dir=asc", "dir=asc"],
		["sort=amount&dir=asc", "sort=amount&dir=asc"],
		["src=subscription", "src=subscription"],
		["q=%20swiggy%20", "q=swiggy"],
		["q=chai+point", "q=chai%20point"],
		["q=50%25", "q=50%25"],
		["q=Cafe%CC%81", "q=Caf%C3%A9"],
		["q=1,240.50", "q=1%2C240.50"],
		["q=%20%20%20", ""],
		// Q3, D-498: text of invisible characters only is empty, so it is no search.
		["q=%E2%80%8B", ""],
		["q=%E2%80%8B%20%E2%81%A0", ""],
		["from=&to=&min=&max=&src=&goal=&sort=&dir=&group=", ""],
		["cat=", ""],
		["type=,", ""],
		["foo=1&txn=0192&new=1&view=abc", ""],
		[`goal=${GOAL_ID.toUpperCase()}`, `goal=${GOAL_ID}`],
	])("normalizes %j to %j with no notice", (query, normalized) => {
		expect(normalize(query)).toEqual({ query: normalized, invalid: [] });
	});

	test.each([
		["min=1,500", ["min"], "grouping in a URL amount"],
		["min=1500.505", ["min"], "too many decimals"],
		["min=abc", ["min"], "not a number"],
		["min=0", ["min"], "a zero bound"],
		["max=0.00", ["max"], "a zero bound with decimals"],
		["max=1000000000", ["max"], "above MON-5"],
		["min=900&max=100", ["min", "max"], "min above max"],
		[
			"from=2026-02-30&to=2026-03-01",
			["from", "to"],
			"a date that does not exist",
		],
		["from=2026-1-01&to=2026-01-31", ["from", "to"], "a malformed date"],
		[
			"from=2026-02-29&to=2026-03-01",
			["from", "to"],
			"29 February outside a leap year",
		],
		[
			"from=2026-10-01&to=2026-10-32",
			["from", "to"],
			"an end date that does not exist",
		],
		["from=2026-10-01", ["from"], "a range with no end"],
		["to=2026-10-31", ["to"], "a range with no start"],
		[
			"from=2026-10-01&from=2026-10-02&to=2026-10-31",
			["from", "to"],
			"a repeated date",
		],
		["type=expense,transfer", ["type"], "an unknown type"],
		["cat=pizza", ["cat"], "an unknown category"],
		["cat=food,pizza", ["cat"], "one unknown category among known ones"],
		["cat=food&cat=shopping", ["cat"], "a repeated list"],
		["goal=abc", ["goal"], "a Goal that is not a UUID"],
		["sub=12345", ["sub"], "a Subscription that is not a UUID"],
		["src=bank", ["src"], "an unknown source"],
		["q=a", ["q"], "one character of text"],
		["q=ab%09cd", ["q"], "a control character"],
		[`q=${"a".repeat(101)}`, ["q"], "101 characters"],
		[`q=${"1".repeat(101)}`, ["q"], "101 digits"],
		["sort=price", ["sort"], "an unknown sort"],
		["dir=up", ["dir"], "an unknown direction"],
		["group=week", ["group"], "an unknown group"],
	] as [string, FilterParam[], string][])(
		"drops %j with the notice: %s",
		(query, invalid) => {
			const result = normalize(query);
			expect(result.invalid).toEqual(invalid);
			expect(result.query).toBe("");
		},
	);

	describe("grouping", () => {
		// AC-F03-33
		test.each([
			[
				"day grouping with the amount sort is dropped with the notice",
				"sort=amount&group=day",
				"sort=amount",
				["group"],
			],
			[
				"payee grouping is kept with the amount sort",
				"sort=amount&group=payee",
				"sort=amount&group=payee",
				[],
			],
			[
				"an unknown group is dropped with the notice",
				"group=week",
				"",
				["group"],
			],
			[
				"no grouping with the date sort is kept",
				"group=none",
				"group=none",
				[],
			],
		])("%s", (_name, search, query, invalid) => {
			expect(normalize(search)).toEqual({ query, invalid });
		});

		// AC-F03-33
		test("day grouping and no grouping are each their sort's default", () => {
			expect(normalize("group=day")).toEqual({ query: "", invalid: [] });
			expect(normalize("sort=amount&group=none")).toEqual({
				query: "sort=amount",
				invalid: [],
			});
		});

		// AC-F03-33
		test("with an unknown sort, the date sort's day grouping stays valid", () => {
			expect(read("sort=price&group=day")).toEqual({
				filter: {},
				list: DEFAULT_LIST,
				invalid: ["sort"],
			});
		});
	});

	test("drops only what is invalid and keeps every valid parameter", () => {
		expect(normalize("cat=food&min=abc&q=swiggy&sort=amount&dir=up")).toEqual({
			query: "cat=food&q=swiggy&sort=amount",
			invalid: ["min", "dir"],
		});
	});

	test("lists dropped parameters in the URL's fixed order", () => {
		expect(read("group=week&q=a&cat=pizza&from=2026-13-01").invalid).toEqual([
			"from",
			"cat",
			"q",
			"group",
		]);
	});

	test("accepts a search of exactly 100 characters, counted in code points", () => {
		expect(normalize(`q=${"a".repeat(100)}`).invalid).toEqual([]);
		const emoji = encodeURIComponent("👍".repeat(100));
		expect(read(`q=${emoji}`).filter.q).toBe("👍".repeat(100));
	});

	test("accepts a search of exactly 3 characters", () => {
		expect(read("q=abc").filter).toEqual({ q: "abc" });
	});
});

describe("reading the golden list checks", () => {
	// docs/03-golden-dataset.md, "Transactions list checks".
	test.each([
		[
			"A",
			"from=2026-10-01&to=2026-10-31",
			{ from: "2026-10-01", to: "2026-10-31" },
		],
		[
			"B",
			"from=2026-10-01&to=2026-10-31&cat=food",
			{ from: "2026-10-01", to: "2026-10-31", cat: ["food"] },
		],
		[
			"C",
			"from=2026-09-01&to=2026-10-31&cat=shopping",
			{ from: "2026-09-01", to: "2026-10-31", cat: ["shopping"] },
		],
		["D", "q=swiggy", { q: "swiggy" }],
		[
			"E",
			"from=2026-10-01&to=2026-10-31&src=subscription",
			{ from: "2026-10-01", to: "2026-10-31", src: "subscription" },
		],
		[
			"F",
			"type=goal_contribution,goal_withdrawal",
			{ type: ["goal_contribution", "goal_withdrawal"] },
		],
		["G", "q=groceries", { q: "groceries" }],
		["H", "q=649", { q: "649" }],
		[
			"I",
			"from=2026-11-01&to=2026-11-02",
			{ from: "2026-11-01", to: "2026-11-02" },
		],
	] as [string, string, TransactionFilter][])(
		"check %s",
		(_check, query, filter) => {
			expect(read(query)).toEqual({ filter, list: DEFAULT_LIST, invalid: [] });
		},
	);

	test("reads amounts into minor units and every other field as given", () => {
		expect(
			read(
				`from=2026-09-01&to=2026-10-31&type=expense&cat=food&goal=${GOAL_ID}&sub=${GOAL_ID}&src=manual&min=500&max=2900.5&q=bigbasket&sort=amount&dir=asc&group=category`,
			),
		).toEqual({
			filter: {
				from: "2026-09-01",
				to: "2026-10-31",
				type: ["expense"],
				cat: ["food"],
				goal: GOAL_ID,
				sub: GOAL_ID,
				src: "manual",
				minMinor: 50000,
				maxMinor: 290050,
				q: "bigbasket",
			},
			list: { sort: "amount", dir: "asc", group: "category" },
			invalid: [],
		});
	});
});

describe("equivalent URLs share one normalized filter (the query key)", () => {
	test("whatever the order, repeats and spelling of amounts", () => {
		const a = read("type=refund,expense&from=2026-10-01&to=2026-10-31&min=500");
		const b = read(
			"to=2026-10-31&min=500.00&type=expense,refund,expense&from=2026-10-01",
		);

		expect(a).toEqual(b);
		expect(Object.keys(a.filter)).toEqual(Object.keys(b.filter));
	});

	test("keys follow the URL's fixed order, so serialized keys match too", () => {
		const { filter } = read("q=swiggy&cat=food&to=2026-10-31&from=2026-10-01");
		expect(Object.keys(filter)).toEqual(["from", "to", "cat", "q"]);
	});
});

describe("amounts by currency", () => {
	test.each([
		["JPY", "min=1500", "min=1500", []],
		["JPY", "min=1500.5", "", ["min"]],
		["KWD", "min=1.25", "min=1.250", []],
		["KWD", "min=1.2505", "", ["min"]],
		["USD", "max=999999999.99", "max=999999999.99", []],
	] as [CurrencyCode, string, string, FilterParam[]][])(
		"in %s, %j normalizes to %j",
		(currency, query, normalized, invalid) => {
			expect(normalize(query, currency)).toEqual({
				query: normalized,
				invalid,
			});
		},
	);
});

describe("writeFilterQuery", () => {
	test("writes nothing for the default filter and list", () => {
		expect(writeFilterQuery({}, DEFAULT_LIST, { currency: "INR" })).toBe("");
	});

	test("writes every field in the fixed order", () => {
		expect(
			writeFilterQuery(
				{
					q: "a b",
					maxMinor: 100000,
					minMinor: 100,
					src: "subscription",
					sub: GOAL_ID,
					goal: GOAL_ID,
					cat: ["shopping", "food"],
					type: ["refund", "expense"],
					to: "2026-10-31",
					from: "2026-10-01",
				},
				{ sort: "amount", dir: "asc", group: "payee" },
				{ currency: "INR" },
			),
		).toBe(
			`from=2026-10-01&to=2026-10-31&type=expense,refund&cat=food,shopping&goal=${GOAL_ID}&sub=${GOAL_ID}&src=subscription&min=1.00&max=1000.00&q=a%20b&sort=amount&dir=asc&group=payee`,
		);
	});

	test("omits an empty list", () => {
		expect(
			writeFilterQuery({ cat: [], type: [] }, DEFAULT_LIST, {
				currency: "INR",
			}),
		).toBe("");
	});

	test("omits the group when it is the sort's default, and writes it otherwise", () => {
		const inr = { currency: "INR" } as const;
		expect(
			writeFilterQuery({}, { sort: "date", dir: "desc", group: "day" }, inr),
		).toBe("");
		expect(
			writeFilterQuery({}, { sort: "date", dir: "desc", group: "none" }, inr),
		).toBe("group=none");
		expect(
			writeFilterQuery(
				{},
				{ sort: "amount", dir: "desc", group: "none" },
				inr,
			),
		).toBe("sort=amount");
	});

	test("reads back to the same filter and list", () => {
		const cases: [TransactionFilter, ListParams][] = [
			[{}, DEFAULT_LIST],
			[{ q: "Café & co. 50%" }, DEFAULT_LIST],
			[{ q: "1,23,456.50" }, { sort: "amount", dir: "asc", group: "none" }],
			[{ type: ["income"], minMinor: 1, maxMinor: 99999999999 }, DEFAULT_LIST],
			[
				{
					from: "2025-12-01",
					to: "2026-11-30",
					cat: ["food", "health"],
					src: "manual",
				},
				{ sort: "date", dir: "asc", group: "category" },
			],
		];
		for (const [filter, list] of cases) {
			const query = writeFilterQuery(filter, list, { currency: "INR" });
			expect(read(query)).toEqual({ filter, list, invalid: [] });
		}
	});
});

describe("checkQuery (BR-F03-34)", () => {
	test("answers the search trimmed and in NFC", () => {
		expect(checkQuery(" Cafe\u0301 ", "INR")).toEqual({
			ok: true,
			q: "Caf\u00e9",
		});
	});

	test("treats a missing or blank search as absent", () => {
		expect(checkQuery(undefined, "INR")).toEqual({ ok: true, q: undefined });
		expect(checkQuery("   ", "INR")).toEqual({ ok: true, q: undefined });
	});

	// Q3, D-498: a search of invisible characters only is blank too.
	test("treats a search of zero-width spaces as absent", () => {
		expect(checkQuery("\u200b\u200b", "INR")).toEqual({
			ok: true,
			q: undefined,
		});
	});

	// B3, D-498: it would reach `jsonb` in a saved view, which Postgres refuses.
	test("refuses a lone surrogate as a character problem", () => {
		expect(checkQuery("cafe\ud800 bar", "INR")).toEqual({
			ok: false,
			reason: "characters",
		});
	});

	test.each([
		["ab\u0007c", "characters"],
		["a".repeat(101), "too_long"],
		["ab", "too_short"],
		["0", "too_short"],
	])("refuses %j: %s", (raw, reason) => {
		expect(checkQuery(raw, "INR")).toEqual({ ok: false, reason });
	});

	test("keeps a short search that is an amount", () => {
		expect(checkQuery("12", "INR")).toEqual({ ok: true, q: "12" });
	});
});

// T1: the reader's edges (BR-F03-33, BR-F03-34, D-458).
describe("reading a URL, edge cases", () => {
	test.each([
		["q=%2B91", "+91", "an encoded plus"],
		["q=a%2Bb", "a+b", "an encoded plus between letters"],
		["q=a+b", "a b", "a plus is a space"],
		["q=%ZZ", "%ZZ", "a malformed escape is kept as written"],
		["q=100%25", "100%", "an encoded percent"],
		["q=%E2%80%A8abc", "abc", "a line separator at the start is trimmed"],
	])("reads %j as the search %j: %s", (query, q) => {
		expect(read(query)).toMatchObject({ filter: { q }, invalid: [] });
	});

	test("refuses a line separator inside the search", () => {
		expect(read("q=a%E2%80%A8bc")).toMatchObject({ filter: {}, invalid: ["q"] });
	});

	test.each([
		["takes a search of one line separator as no search", "q=%E2%80%A8"],
		["an empty value counts as absent", "type=&cat=&q=&from=&to="],
		[
			"names are case-sensitive: Type is not type",
			"Type=expense&CAT=food&Q=swiggy",
		],
	])("%s", (_name, search) => {
		expect(read(search)).toEqual({
			filter: {},
			list: DEFAULT_LIST,
			invalid: [],
		});
	});

	test("normalizes a decomposed search to NFC", () => {
		expect(read("q=Cafe%CC%81").filter.q).toBe("Caf\u00e9");
		expect(normalize("q=Cafe%CC%81").query).toBe("q=Caf%C3%A9");
	});

	test("holds a search of 100 emoji and refuses 101, counting code points", () => {
		expect(read(`q=${"\u{1f44d}".repeat(100)}`).invalid).toEqual([]);
		expect(read(`q=${"\u{1f44d}".repeat(101)}`).invalid).toEqual(["q"]);
	});

	test("reads an encoded comma in a list as the comma", () => {
		expect(read("cat=food%2Cshopping").filter).toEqual(
			read("cat=food,shopping").filter,
		);
		expect(read("cat=food%2Cshopping").filter.cat).toEqual(["food", "shopping"]);
	});

	test("reads the nil UUID and any hex UUID as a Goal, in lowercase", () => {
		const nil = "00000000-0000-0000-0000-000000000000";
		expect(read(`goal=${nil}`).filter.goal).toBe(nil);
		expect(
			read(`goal=${"F".repeat(8)}-FFFF-FFFF-FFFF-${"F".repeat(12)}`).filter
				.goal,
		).toBe(`${"f".repeat(8)}-ffff-ffff-ffff-${"f".repeat(12)}`);
	});

	test("refuses a UUID with a wrong length or a stray character", () => {
		for (const goal of [
			"00000000-0000-0000-0000-00000000000",
			"00000000-0000-0000-0000-0000000000000",
			"0000000000000000000000000000000",
			"00000000-0000-0000-0000-00000000000g",
			" 00000000-0000-0000-0000-000000000000",
		]) {
			expect(read(`goal=${encodeURIComponent(goal)}`).invalid).toEqual([
				"goal",
			]);
		}
	});

	// D-458: two values, even two empty ones, are a repeated name.
	test("a repeated name is invalid even when both values are empty", () => {
		expect(read("type=&type=").invalid).toEqual(["type"]);
		expect(read("type=expense&type=").invalid).toEqual(["type"]);
		expect(read("q=&q=").invalid).toEqual(["q"]);
	});

	test("values are case-sensitive: Expense and FOOD are invalid", () => {
		expect(read("type=Expense").invalid).toEqual(["type"]);
		expect(read("cat=FOOD").invalid).toEqual(["cat"]);
		expect(read("src=Manual").invalid).toEqual(["src"]);
		expect(read("sort=Amount").invalid).toEqual(["sort"]);
	});

	test("a list with one bad item is invalid as a whole", () => {
		expect(read("cat=food,pizza")).toMatchObject({
			filter: {},
			invalid: ["cat"],
		});
	});

	test("skips empty items in a list", () => {
		expect(read("cat=,food,,shopping,").filter.cat).toEqual([
			"food",
			"shopping",
		]);
	});
});

describe("DEFAULT_LIST (BR-F03-33)", () => {
	test("is the list's own defaults: newest first, grouped by day", () => {
		expect(SHARED_DEFAULT_LIST).toEqual({
			sort: "date",
			dir: "desc",
			group: "day",
		});
	});

	test("writes no list parameter, so a link that ignores the list names none", () => {
		expect(
			writeFilterQuery({ cat: ["food"] }, SHARED_DEFAULT_LIST, {
				currency: "INR",
			}),
		).toBe("cat=food");
	});
});

describe("transactionsHref (root 6.9)", () => {
	test("an empty filter is the page itself", () => {
		expect(transactionsHref({}, "INR")).toBe("/transactions");
	});

	test("a month's spending names its dates and types, sorted", () => {
		expect(
			transactionsHref(
				{
					from: "2026-10-01",
					to: "2026-10-31",
					type: ["refund", "expense"],
				},
				"INR",
			),
		).toBe("/transactions?from=2026-10-01&to=2026-10-31&type=expense,refund");
	});

	test("one day is a range of one", () => {
		expect(
			transactionsHref({ from: "2026-10-09", to: "2026-10-09" }, "INR"),
		).toBe("/transactions?from=2026-10-09&to=2026-10-09");
	});

	test("parameters come in the fixed order whatever order the filter holds them", () => {
		expect(
			transactionsHref(
				{
					cat: ["food"],
					to: "2026-10-31",
					type: ["income"],
					from: "2026-10-01",
				},
				"INR",
			),
		).toBe("/transactions?from=2026-10-01&to=2026-10-31&type=income&cat=food");
	});

	test("a list is deduplicated and its items sorted", () => {
		expect(
			transactionsHref(
				{
					type: [
						"goal_withdrawal",
						"goal_contribution",
						"goal_withdrawal",
					],
				},
				"INR",
			),
		).toBe("/transactions?type=goal_contribution,goal_withdrawal");
	});

	test("amounts are written with the currency's decimals", () => {
		expect(transactionsHref({ minMinor: 150000 }, "INR")).toBe(
			"/transactions?min=1500.00",
		);
		expect(transactionsHref({ minMinor: 1500 }, "JPY")).toBe(
			"/transactions?min=1500",
		);
		expect(transactionsHref({ minMinor: 1500 }, "KWD")).toBe(
			"/transactions?min=1.500",
		);
	});

	test("a search is encoded", () => {
		expect(transactionsHref({ q: "a&b" }, "INR")).toBe("/transactions?q=a%26b");
	});

	test("the link reads back as the filter it was made from", () => {
		const filter: TransactionFilter = {
			from: "2026-10-01",
			to: "2026-10-31",
			type: ["expense", "refund"],
			cat: ["food"],
		};
		const query = transactionsHref(filter, "INR").split("?")[1] ?? "";
		expect(read(query).filter).toEqual(filter);
		expect(read(query).invalid).toEqual([]);
	});
});

describe("a filter that is not there is left out, not kept as empty", () => {
	test.each(["", "type=,", "cat=,,", "type=&cat=&q=", "q=%20"])(
		"%j reads as no filter at all",
		(query) => {
			expect(read(query).filter).toStrictEqual({});
		},
	);

	test("one filter alone brings no other", () => {
		expect(read("cat=food").filter).toStrictEqual({ cat: ["food"] });
		expect(read("q=rent").filter).toStrictEqual({ q: "rent" });
		expect(read("type=income").filter).toStrictEqual({ type: ["income"] });
	});
});
