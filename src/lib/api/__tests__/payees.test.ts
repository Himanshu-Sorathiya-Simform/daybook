import { hashKey } from "@tanstack/react-query";
import { describe, expect, test } from "vitest";

import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import {
	GOLDEN_CATEGORIES,
	GOLDEN_PAYEES,
	named,
} from "@/lib/transactions/__tests__/payee-fixtures";
import {
	payeeKeys,
	PAYEES_STALE_MS,
	payeeSearchOptions,
	payeesOptions,
	payeesPath,
} from "../payees";
import { QUERY_ROOTS } from "../query-keys";

const network = testNetwork();

/** The query of a path, read back the way the server reads it. */
const queryOf = (path: string) => new URL(path, "http://daybook.test").searchParams;

describe("payeeKeys", () => {
	test("every key starts with the payees root", () => {
		for (const key of [
			payeeKeys.all,
			payeeKeys.list(),
			payeeKeys.search("swi"),
			payeeKeys.history("Swiggy", 3),
		]) {
			expect(key[0]).toBe(QUERY_ROOTS.payees);
		}
	});

	test("a search is keyed by its text lowered, as the server matches it", () => {
		expect(payeeKeys.search("SWI")).toEqual(payeeKeys.search("swi"));
		expect(payeeKeys.search("swi")).toEqual(["payees", "search", "swi"]);
	});

	test("lowering follows Postgres, so İ is i (D-497)", () => {
		expect(payeeKeys.search("İstanbul")).toEqual([
			"payees",
			"search",
			"istanbul",
		]);
	});

	// AC-F03-43
	test("Swiggy and swiggy share one history key", () => {
		expect(payeeKeys.history("Swiggy", 3)).toEqual(
			payeeKeys.history("swiggy", 3),
		);
	});

	test("the history key holds its months", () => {
		expect(payeeKeys.history("Swiggy", 3)).toEqual([
			"payees",
			"history",
			"swiggy",
			3,
		]);
		expect(hashKey(payeeKeys.history("Swiggy", 1))).not.toBe(
			hashKey(payeeKeys.history("Swiggy", 3)),
		);
	});

	test("the list, a search and a history never collide", () => {
		const hashes = [
			payeeKeys.list(),
			payeeKeys.search("list"),
			payeeKeys.history("list", 3),
		].map(hashKey);
		expect(new Set(hashes).size).toBe(3);
	});
});

describe("payeesPath", () => {
	test("the list has no query", () => {
		expect(payeesPath()).toBe("/api/payees");
	});

	test("a search sends `q`, escaped", () => {
		expect(payeesPath("swi")).toBe("/api/payees?q=swi");
		expect(queryOf(payeesPath("50% & Sons #2")).get("q")).toBe("50% & Sons #2");
	});

	test("an emoji payee travels whole", () => {
		expect(queryOf(payeesPath("☕ Café")).get("q")).toBe("☕ Café");
	});
});

describe("payeesOptions (BR-F03-44)", () => {
	const answer = { items: GOLDEN_PAYEES, categories: GOLDEN_CATEGORIES };

	test("the list is fresh for 5 minutes, keyed apart from searches", async () => {
		const seen = route(network, "get", "/api/payees", () => ok(answer));
		const options = payeesOptions();
		expect(options.queryKey).toEqual(["payees", "list"]);
		expect(options.staleTime).toBe(PAYEES_STALE_MS);
		expect(PAYEES_STALE_MS).toBe(300_000);
		const data = await testClient().fetchQuery(options);
		expect(seen.map((each) => each.path)).toEqual(["/api/payees"]);
		expect(data.items).toHaveLength(13);
	});

	test("a second read inside 5 minutes asks for nothing", async () => {
		const seen = route(network, "get", "/api/payees", () => ok(answer));
		const client = testClient();
		await client.fetchQuery(payeesOptions());
		await client.fetchQuery(payeesOptions());
		expect(seen).toHaveLength(1);
	});

	test("a refused read is an error, never an empty list", async () => {
		route(network, "get", "/api/payees", () => refuse(500, "internal_error"));
		await expect(testClient().fetchQuery(payeesOptions())).rejects.toMatchObject(
			{ status: 500 },
		);
	});
});

describe("payeeSearchOptions (BR-F03-61)", () => {
	test("a search sends its text", async () => {
		const seen = route(network, "get", "/api/payees", () => ok({ items: [] }));
		await testClient().fetchQuery(payeeSearchOptions("Sunrise Apa"));
		expect(seen.map((each) => each.path)).toEqual([
			"/api/payees?q=Sunrise%20Apa",
		]);
	});

	test("a search never overwrites the list", async () => {
		route(network, "get", "/api/payees", ({ path }) =>
			ok({ items: path.includes("?q=") ? [named("Swiggy")] : GOLDEN_PAYEES }),
		);
		const client = testClient();
		await client.fetchQuery(payeesOptions());
		await client.fetchQuery(payeeSearchOptions("swi"));
		expect(client.getQueryData(payeeKeys.list())).toMatchObject({
			items: GOLDEN_PAYEES,
		});
	});
});
