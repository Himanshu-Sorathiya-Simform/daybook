import { QueryClient, skipToken } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import { dashboardKeys, layoutKeys } from "../keys";
import { dashboardOptions, dayTransactionsOptions, layoutOptions } from "../queries";
import { ok, refuse, route, testNetwork, url } from "@/hooks/__tests__/helpers";
import { dashboardAnswer, dayAnswer, layoutAnswer } from "./fixtures";

const network = testNetwork();

const client = () =>
	new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("dashboardOptions (BR-F08-03)", () => {
	test("is keyed under the Dashboard root by month", () => {
		expect(dashboardOptions("2026-10").queryKey).toEqual(
			dashboardKeys.month("2026-10"),
		);
		expect(dashboardOptions("2026-11").queryKey).not.toEqual(
			dashboardOptions("2026-10").queryKey,
		);
	});

	test("reads GET /api/dashboard for the month and answers its data", async () => {
		const answer = dashboardAnswer();
		const seen = route(network, "get", "/api/dashboard", () => ok(answer));
		expect(await client().fetchQuery(dashboardOptions("2026-10"))).toEqual(
			answer,
		);
		expect(seen.map((call) => call.path)).toEqual([
			"/api/dashboard?month=2026-10",
		]);
	});

	test("each month is its own read, and the answers stay apart", async () => {
		const seen = route(network, "get", "/api/dashboard", ({ path }) =>
			ok(
				dashboardAnswer({
					month: path.endsWith("2026-11") ? "2026-11" : "2026-10",
				}),
			),
		);
		const queryClient = client();
		const october = await queryClient.fetchQuery(dashboardOptions("2026-10"));
		const november = await queryClient.fetchQuery(dashboardOptions("2026-11"));
		expect(october.month).toBe("2026-10");
		expect(november.month).toBe("2026-11");
		expect(seen).toHaveLength(2);
		expect(queryClient.getQueryData(dashboardKeys.month("2026-10"))).toBe(
			october,
		);
	});

	test("a cached month is not read again while it is fresh", async () => {
		const seen = route(network, "get", "/api/dashboard", () =>
			ok(dashboardAnswer()),
		);
		const queryClient = client();
		await queryClient.fetchQuery({
			...dashboardOptions("2026-10"),
			staleTime: 60_000,
		});
		await queryClient.fetchQuery({
			...dashboardOptions("2026-10"),
			staleTime: 60_000,
		});
		expect(seen).toHaveLength(1);
	});

	test.each([
		[400, "bad_request"],
		[401, "unauthorized"],
		[403, "profile_required"],
		[500, "internal"],
	])("a %s (%s) is an error, not an empty answer", async (status, code) => {
		route(network, "get", "/api/dashboard", () => refuse(status, code));
		await expect(
			client().fetchQuery(dashboardOptions("2026-10")),
		).rejects.toMatchObject({
			status,
		});
	});

	test("a network failure is an error", async () => {
		network.use(http.get(url("/api/dashboard"), () => HttpResponse.error()));
		await expect(
			client().fetchQuery(dashboardOptions("2026-10")),
		).rejects.toBeDefined();
	});

	test("aborting the query aborts the request", async () => {
		let aborted = false;
		network.use(
			http.get(url("/api/dashboard"), async ({ request }) => {
				request.signal.addEventListener("abort", () => {
					aborted = true;
				});
				await new Promise((resolve) => setTimeout(resolve, 200));
				return ok(dashboardAnswer());
			}),
		);
		const queryClient = client();
		const pending = queryClient.fetchQuery(dashboardOptions("2026-10"));
		await new Promise((resolve) => setTimeout(resolve, 30));
		await queryClient.cancelQueries({
			queryKey: dashboardKeys.month("2026-10"),
		});
		await pending.catch(() => {});
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(aborted).toBe(true);
	});
});

describe("dayTransactionsOptions (BR-F08-31)", () => {
	test("is keyed under the Dashboard root by day", () => {
		expect(dayTransactionsOptions("2026-10-12").queryKey).toEqual(
			dashboardKeys.day("2026-10-12"),
		);
	});

	// AC-F08-16: Amazon Prime's charge on 12 October, Out 1,499.00.
	test("reads F03's list for the one day and answers its rows and group totals", async () => {
		const answer = dayAnswer();
		const seen = route(network, "get", "/api/transactions", () => ok(answer));
		expect(
			await client().fetchQuery(dayTransactionsOptions("2026-10-12")),
		).toEqual(answer);
		expect(seen.map((call) => call.path)).toEqual([
			"/api/transactions?from=2026-10-12&to=2026-10-12&limit=4",
		]);
		expect(answer.groups[0]).toMatchObject({
			key: "2026-10-12",
			outMinor: 149900,
		});
	});

	test("a day with no rows answers no rows and no group", async () => {
		route(network, "get", "/api/transactions", () => ok(dayAnswer([])));
		const answer = await client().fetchQuery(
			dayTransactionsOptions("2026-10-02"),
		);
		expect(answer.items).toEqual([]);
		expect(answer.groups).toEqual([]);
	});

	test("each day is its own read", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		const queryClient = client();
		await queryClient.fetchQuery(dayTransactionsOptions("2026-10-12"));
		await queryClient.fetchQuery(dayTransactionsOptions("2026-10-13"));
		expect(seen).toHaveLength(2);
	});

	test("with no date it asks for nothing", () => {
		expect(dayTransactionsOptions(null).queryFn).toBe(skipToken);
		expect(dayTransactionsOptions(null).queryKey).toEqual(
			dashboardKeys.day(null),
		);
	});

	test("with no date nothing is requested, even when asked to fetch", async () => {
		const seen = route(network, "get", "/api/transactions", () =>
			ok(dayAnswer()),
		);
		await client()
			.fetchQuery(dayTransactionsOptions(null))
			.catch(() => {});
		expect(seen).toHaveLength(0);
	});

	test("an error status is an error", async () => {
		route(network, "get", "/api/transactions", () => refuse(500, "internal"));
		await expect(
			client().fetchQuery(dayTransactionsOptions("2026-10-12")),
		).rejects.toMatchObject({ status: 500 });
	});
});

describe("layoutOptions (BR-F08-22)", () => {
	test("is keyed under the saved views' root", () => {
		expect(layoutOptions().queryKey).toEqual(layoutKeys.views());
	});

	test("reads GET /api/layout and answers the live views", async () => {
		const answer = layoutAnswer();
		const seen = route(network, "get", "/api/layout", () => ok(answer));
		expect(await client().fetchQuery(layoutOptions())).toEqual(answer);
		expect(seen.map((call) => call.path)).toEqual(["/api/layout"]);
	});

	test("a user with no views of their own gets an empty list", async () => {
		route(network, "get", "/api/layout", () => ok(layoutAnswer([])));
		expect((await client().fetchQuery(layoutOptions())).views).toEqual([]);
	});

	test.each([
		[401, "unauthorized"],
		[403, "profile_required"],
		[500, "internal"],
	])("a %s (%s) is an error", async (status, code) => {
		route(network, "get", "/api/layout", () => refuse(status, code));
		await expect(client().fetchQuery(layoutOptions())).rejects.toMatchObject({
			status,
		});
	});
});
