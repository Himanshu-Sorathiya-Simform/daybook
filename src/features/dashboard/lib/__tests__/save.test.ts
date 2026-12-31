import { describe, expect, test, vi } from "vitest";

import { defaultWidgets } from "@/lib/dashboard/views";
import { isUuidV7 } from "@/lib/ids";
import { ok, route, testNetwork } from "@/hooks/__tests__/helpers";
import { inRequests, putViews, SAVE_WAIT_MS } from "../save";
import { screenViews } from "../viewState";

const network = testNetwork();

const views = (count: number) =>
	screenViews(
		Array.from({ length: count }, (_, index) => ({
			id: `0192f0c4-7a1e-7c3b-9d2a-0000000000${String(index + 10)}`,
			name: `View ${index}`,
			widgets: defaultWidgets(),
			changedAt: "2026-11-02T09:00:00.000Z",
		})),
	);

describe("the save's timing (BR-F08-22, D-641)", () => {
	test("waits one second after the last change", () => {
		expect(SAVE_WAIT_MS).toBe(1000);
	});
});

describe("views in requests of at most 10 (BR-F08-22, BR-F08-23)", () => {
	test("none make no request", () => {
		expect(inRequests([])).toEqual([]);
	});

	test.each([
		[1, [1]],
		[10, [10]],
		[11, [10, 1]],
		[20, [10, 10]],
		[23, [10, 10, 3]],
	])("%i views go in requests of %j", (count, sizes) => {
		expect(inRequests(views(count)).map((each) => each.length)).toEqual(sizes);
	});

	test("keeps the order given", () => {
		const all = views(12);
		expect(
			inRequests(all)
				.flat()
				.map((each) => each.id),
		).toEqual(all.map((each) => each.id));
	});
});

describe("PUT /api/layout (BR-F08-22, BR-F08-23)", () => {
	test("sends the format and each view's five fields, with a new Idempotency-Key", async () => {
		const seen = route(network, "put", "/api/layout", () =>
			ok({ views: [], results: [] }),
		);
		const [one] = views(1);
		await putViews([one!]);
		await putViews([one!]);
		expect(seen[0]!.method).toBe("PUT");
		expect(seen[0]!.path).toBe("/api/layout");
		expect(seen[0]!.body).toEqual({
			formatVersion: 1,
			views: [
				{
					id: one!.id,
					name: "View 0",
					widgets: one!.widgets,
					changedAt: "2026-11-02T09:00:00.000Z",
					deleted: false,
				},
			],
		});
		const keys = seen.map((call) => call.headers.get("idempotency-key"));
		expect(keys.every((key) => isUuidV7(key))).toBe(true);
		expect(keys[0]).not.toBe(keys[1]);
	});

	test("answers the results and the stored views", async () => {
		const answer = {
			views: [],
			results: [{ id: "x", applied: false, reason: "limit" }],
		};
		route(network, "put", "/api/layout", () => ok(answer));
		expect(await putViews(views(1))).toEqual(answer);
	});
});

test("a send outlives the page only when it is asked to", async () => {
	route(network, "put", "/api/layout", () => ok({ views: [], results: [] }));
	const sent = vi.spyOn(globalThis, "fetch");
	await putViews(views(1));
	await putViews(views(1), { keepalive: true });
	expect(sent.mock.calls.map(([, init]) => init?.keepalive ?? false)).toEqual([
		false,
		true,
	]);
	sent.mockRestore();
});
