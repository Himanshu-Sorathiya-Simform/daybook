import { act, cleanup } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	type Seen,
	testNetwork,
	url,
} from "@/hooks/__tests__/helpers";
import { isUuidV7 } from "@/lib/ids";
import type { DashboardView } from "@/lib/dashboard/views";
import { layoutKeys } from "../../lib/keys";
import { layoutAnswer } from "../../lib/__tests__/fixtures";
import { useDashboardViews } from "../useDashboardViews";
import { useSaveViews } from "../useSaveViews";

const network = testNetwork({ restoreMocks: true });

const A = "0192f0c4-7a1e-7c3b-9d2a-000000000001";
const B = "0192f0c4-7a1e-7c3b-9d2a-000000000002";
const NOW = new Date("2026-11-02T10:00:00.000Z");
const STORED = layoutAnswer().views[0]!;

beforeEach(() => {
	// Only the clock and timers are fake: the network is MSW's.
	vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
	vi.setSystemTime(NOW);
});
afterEach(async () => {
	// Closing a page sends what waits (D-665): that send needs an answer, and each test's page
	// and its last send must be over before the next test's handlers are set.
	network.use(
		http.put(url("/api/layout"), () =>
			HttpResponse.json({ data: { views: [], results: [] } }),
		),
	);
	cleanup();
	toast.dismiss();
	vi.useRealTimers();
	await new Promise((resolve) => setTimeout(resolve, 30));
	document.cookie = "daybook_view_dashboard=; Max-Age=0; Path=/";
});

/** The page's two hooks together, as `DashboardPage` uses them. */
function useBoth(views: DashboardView[], viewId: string | null) {
	const state = useDashboardViews({ views, viewId });
	useSaveViews({
		pending: state.pending,
		onSaved: state.saved,
		onFailed: state.failed,
	});
	return state;
}

function open(views: DashboardView[] = [STORED], viewId: string | null = A) {
	return renderHookInApp(() => useBoth(views, viewId));
}

const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const edit = (hook: ReturnType<typeof open>, change: () => void) => {
	act(() => hook.result.current.customize());
	act(change);
};
const hideRecent = (hook: ReturnType<typeof open>) =>
	edit(hook, () => hook.result.current.hide("recent"));

const putTo = (calls: Seen[]) => calls.filter((call) => call.method === "PUT");
const bodyOf = (call: Seen) =>
	call.body as {
		formatVersion: number;
		views: { id: string; name: string; changedAt: string; deleted: boolean }[];
	};

/** A PUT that answers when told to, so a test can act while it is on its way. */
function held() {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { gate, release };
}

const applied = (...ids: string[]) =>
	ok({
		views: [STORED],
		results: ids.map((id) => ({ id, applied: true })),
	});

const connection = (online: boolean) => {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
	act(() => {
		window.dispatchEvent(new Event(online ? "online" : "offline"));
	});
};

// AC-F08-20, AC-F08-37
describe("saving after a change (BR-F08-22, D-641, AC-F08-20)", () => {
	test("sends nothing for a page that was only opened", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		open();
		await later(5000);
		expect(sent).toHaveLength(0);
	});

	test("sends nothing for Customize opened and closed with no change", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.done());
		await later(5000);
		expect(sent).toHaveLength(0);
	});

	test("one change is sent one second later, not before", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		await later(999);
		expect(sent).toHaveLength(0);
		await later(1);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		const body = bodyOf(sent[0]!);
		expect(body.formatVersion).toBe(1);
		expect(body.views).toHaveLength(1);
		expect(body.views[0]).toMatchObject({
			id: A,
			name: "Budget watch",
			deleted: false,
			changedAt: NOW.toISOString(),
		});
		expect(sent[0]!.method).toBe("PUT");
		expect(isUuidV7(sent[0]!.headers.get("idempotency-key"))).toBe(true);
	});

	test("three changes within a second are one send, one second after the last", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.hide("recent"));
		await later(600);
		act(() => hook.result.current.move("budgets", 1));
		await later(600);
		act(() => hook.result.current.resize("goals", 6));
		await later(999);
		expect(sent).toHaveLength(0);
		await later(1);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		await later(5000);
		expect(sent).toHaveLength(1);
		const widgets = (
			bodyOf(sent[0]!).views[0] as unknown as {
				widgets: { id: string; size: number; hidden: boolean }[];
			}
		).widgets;
		expect(widgets.find((entry) => entry.id === "recent")?.hidden).toBe(true);
		expect(widgets.find((entry) => entry.id === "goals")?.size).toBe(6);
	});

	test("the send carries the last change's time", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.hide("recent"));
		await later(500);
		act(() => hook.result.current.hide("goals"));
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(bodyOf(sent[0]!).views[0]!.changedAt).toBe(
			new Date(NOW.getTime() + 500).toISOString(),
		);
	});

	test("two sends have two Idempotency-Keys", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.hide("goals"));
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		const [first, second] = sent.map((call) =>
			call.headers.get("idempotency-key"),
		);
		expect(isUuidV7(first!)).toBe(true);
		expect(isUuidV7(second!)).toBe(true);
		expect(first).not.toBe(second);
	});

	test("an answered send is not sent again", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		await later(10_000);
		expect(sent).toHaveLength(1);
		expect(hook.result.current.pending).toEqual([]);
	});

	test("a new view, a rename and a deletion are sent as views, the deletion as a marker", async () => {
		const sent = route(network, "put", "/api/layout", () =>
			ok({
				views: [],
				results: [],
			}),
		);
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.rename("Weekly"));
		act(() => hook.result.current.remove());
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(bodyOf(sent[0]!).views).toEqual([
			expect.objectContaining({
				id: A,
				name: "Weekly",
				deleted: true,
			}),
		]);
	});

	test("sends a deletion before the new view that takes its place, oldest change first", async () => {
		const sent = route(network, "put", "/api/layout", () =>
			ok({ views: [], results: [] }),
		);
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.remove());
		await later(10);
		act(() => hook.result.current.newView());
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(bodyOf(sent[0]!).views.map((each) => each.deleted)).toEqual([
			true,
			false,
		]);
	});

	test("Cancel is a change too, and is sent", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		act(() => hook.result.current.done());
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.customize());
		act(() => hook.result.current.hide("goals"));
		act(() => hook.result.current.cancel());
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		const widgets = (
			bodyOf(sent[1]!).views[0] as unknown as {
				widgets: { id: string; hidden: boolean }[];
			}
		).widgets;
		expect(widgets.find((entry) => entry.id === "goals")?.hidden).toBe(false);
		expect(widgets.find((entry) => entry.id === "recent")?.hidden).toBe(true);
	});

	test("an answer keeps the stored views as the page's copy", async () => {
		const other = { ...STORED, id: B, name: "Other" };
		route(network, "put", "/api/layout", () =>
			ok({ views: [STORED, other], results: [{ id: A, applied: true }] }),
		);
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.queryClient.getQueryData(layoutKeys.views())).toEqual({
				views: [STORED, other],
			}),
		);
	});
});

// AC-F08-20, AC-F08-37
describe("a change while a send is on its way (BR-F08-22, AC-F08-20)", () => {
	test("is sent in the next send, after the answer, and the answer does not undo it", async () => {
		const first = held();
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			if (index === 0) await first.gate;
			return applied(A);
		});
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.hide("goals"));
		await later(3000);
		// The first is still unanswered, so the second waits.
		expect(sent).toHaveLength(1);
		first.release();
		await later(1500);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(
			(
				bodyOf(sent[1]!).views[0] as unknown as {
					widgets: { id: string; hidden: boolean }[];
				}
			).widgets.find((entry) => entry.id === "goals")?.hidden,
		).toBe(true);
		expect(
			hook.result.current.current.widgets.find((entry) => entry.id === "goals")
				?.hidden,
		).toBe(true);
	});

	test("a stored view that comes back for the first send does not replace the newer edit", async () => {
		const first = held();
		const newer = {
			...STORED,
			name: "Server's",
			changedAt: "2026-11-02T11:00:00.000Z",
		};
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			if (index === 0) {
				await first.gate;
				return ok({
					views: [newer],
					results: [{ id: A, applied: false }],
				});
			}
			return applied(A);
		});
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.rename("Mine"));
		first.release();
		await later(1500);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(hook.result.current.current.name).toBe("Mine");
		expect(bodyOf(sent[1]!).views[0]!.name).toBe("Mine");
	});

	test("a send is never on its way twice at once", async () => {
		const first = held();
		let inFlight = 0;
		let most = 0;
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			inFlight += 1;
			most = Math.max(most, inFlight);
			if (index === 0) await first.gate;
			inFlight -= 1;
			return applied(A);
		});
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.hide("goals"));
		await later(2000);
		act(() => hook.result.current.hide("budgets"));
		await later(2000);
		first.release();
		await later(1500);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		await later(5000);
		expect(most).toBe(1);
	});
});

// AC-F08-20, AC-F08-37
describe("each answer (BR-F08-22, AC-F08-20)", () => {
	test("applied: nothing changes on screen and nothing is said", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		const status = hook.result.current.status;
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		await later(10);
		expect(hook.result.current.status).toEqual(status);
		expect(hook.result.current.selectedId).toBe(A);
	});

	test("not applied with the view stored: the stored view shows", async () => {
		const stored = {
			...STORED,
			name: "From another tab",
			changedAt: "2026-11-02T10:30:00.000Z",
		};
		const sent = route(network, "put", "/api/layout", () =>
			ok({ views: [stored], results: [{ id: A, applied: false }] }),
		);
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.rename("Mine"));
		act(() => hook.result.current.done());
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.current.name).toBe("From another tab"),
		);
		await later(5000);
		// It is the server's version, so there is nothing to send again.
		expect(sent).toHaveLength(1);
	});

	test("not applied for a view the answer lacks: it leaves the pills and Overview shows", async () => {
		const sent = route(network, "put", "/api/layout", () =>
			ok({ views: [], results: [{ id: A, applied: false }] }),
		);
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.selectedId).toBe("overview"),
		);
		expect(hook.result.current.pills.map((pill) => pill.id)).toEqual([
			"overview",
		]);
		expect(hook.result.current.editing).toBe(false);
		expect(hook.result.current.status?.text).toBe(
			"This view was deleted on another device.",
		);
		await later(5000);
		expect(sent).toHaveLength(1);
	});

	test("limit: the view leaves and the reason shows", async () => {
		route(network, "put", "/api/layout", () =>
			ok({
				views: [],
				results: [{ id: A, applied: false, reason: "limit" }],
			}),
		);
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.selectedId).toBe("overview"),
		);
		expect(hook.result.current.status).toMatchObject({
			text: "You can save up to 5 views of your own.",
			kind: "refusal",
		});
		expect(hook.result.current.pills).toHaveLength(1);
	});

	test("more than 10 views go in requests of 10, the rest after the answer", async () => {
		const sent = route(network, "put", "/api/layout", (call) =>
			ok({
				views: [],
				results: bodyOf(call).views.map((each) => ({
					id: each.id,
					applied: true,
				})),
			}),
		);
		const hook = open([], null);
		// Twelve views made and cancelled within the wait leave twelve deletion markers pending.
		for (let index = 0; index < 12; index += 1) {
			act(() => hook.result.current.newView());
			act(() => hook.result.current.cancel());
			await later(1);
		}
		expect(hook.result.current.pending).toHaveLength(12);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		await later(1500);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(bodyOf(sent[0]!).views).toHaveLength(10);
		expect(bodyOf(sent[1]!).views).toHaveLength(2);
		expect(hook.result.current.pending).toEqual([]);
	});
});

// AC-F08-20, AC-F08-37
describe("a failed send (BR-F08-22, AC-F08-20)", () => {
	const reload = (calls: Seen[]) => calls.filter((call) => call.method === "GET");

	test.each([
		["a 500", () => refuse(500, "internal")],
		["a 401", () => refuse(401, "unauthorized")],
		["a 403", () => refuse(403, "forbidden")],
		["a 409", () => refuse(409, "id_conflict")],
		["a 422", () => refuse(422, "validation_failed")],
		["a 429", () => refuse(429, "rate_limited")],
		["a 408", () => refuse(408, "timeout")],
	])(
		"%s reads the views again, shows them and the toast",
		async (_name, answer) => {
			const server = {
				...STORED,
				name: "Server's",
				changedAt: "2026-11-02T08:00:00.000Z",
			};
			const sent = route(network, "put", "/api/layout", answer);
			const read = route(network, "get", "/api/layout", () =>
				ok({ views: [server] }),
			);
			const hook = open();
			act(() => hook.result.current.customize());
			act(() => hook.result.current.rename("Mine"));
			await later(1000);
			await vi.waitFor(() =>
				expect(hook.result.current.status?.text).toBe(
					"Your dashboard layout couldn't be saved.",
				),
			);
			expect(reload(read)).toHaveLength(1);
			expect(putTo(sent)).toHaveLength(1);
			expect(hook.result.current.current.name).toBe("Server's");
			expect(hook.result.current.status?.kind).toBe("refusal");
			// Nothing is left to send, so it stops there.
			await later(10_000);
			expect(putTo(sent)).toHaveLength(1);
		},
	);

	test("a network error is a failure too", async () => {
		const sent = route(network, "put", "/api/layout", () => {
			throw new TypeError("Failed to fetch");
		});
		const read = route(network, "get", "/api/layout", () =>
			ok({ views: [STORED] }),
		);
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.status?.text).toBe(
				"Your dashboard layout couldn't be saved.",
			),
		);
		expect(sent).toHaveLength(1);
		expect(reload(read)).toHaveLength(1);
		// What the user hid is back, as the server holds it.
		expect(
			hook.result.current.current.widgets.find(
				(entry) => entry.id === "recent",
			)?.hidden,
		).toBe(false);
	});

	test("the view being edited is gone on the server: Overview shows and Customize ends", async () => {
		route(network, "put", "/api/layout", () => refuse(500, "internal"));
		route(network, "get", "/api/layout", () => ok({ views: [] }));
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.selectedId).toBe("overview"),
		);
		expect(hook.result.current.editing).toBe(false);
	});

	test("when the read fails too, the screen stays and the toast shows, and a later change sends again", async () => {
		const sent = route(network, "put", "/api/layout", (_call, index) =>
			index === 0 ? refuse(500, "internal") : applied(A),
		);
		route(network, "get", "/api/layout", () => refuse(500, "internal"));
		const hook = open();
		act(() => hook.result.current.customize());
		act(() => hook.result.current.hide("recent"));
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.status?.text).toBe(
				"Your dashboard layout couldn't be saved.",
			),
		);
		expect(hook.result.current.editing).toBe(true);
		expect(
			hook.result.current.current.widgets.find(
				(entry) => entry.id === "recent",
			)?.hidden,
		).toBe(true);
		// It does not retry by itself.
		await later(10_000);
		expect(sent).toHaveLength(1);
		act(() => hook.result.current.hide("goals"));
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		// The earlier change goes with it: both are pending.
		const widgets = (
			bodyOf(sent[1]!).views[0] as unknown as {
				widgets: { id: string; hidden: boolean }[];
			}
		).widgets;
		expect(
			widgets.filter((entry) => entry.hidden).map((entry) => entry.id),
		).toEqual(expect.arrayContaining(["recent", "goals"]));
	});
});

// AC-F08-20, AC-F08-37
describe("with no connection (BR-F08-22, AC-F08-20)", () => {
	test("pagehide after a send that failed, with its read failing too, sends the views that never went", async () => {
		const sent = route(network, "put", "/api/layout", (_call, index) =>
			index === 0 ? refuse(500, "internal") : applied(A),
		);
		route(network, "get", "/api/layout", () => refuse(500, "internal"));
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() =>
			expect(hook.result.current.status?.text).toBe(
				"Your dashboard layout couldn't be saved.",
			),
		);
		expect(sent).toHaveLength(1);
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(bodyOf(sent[1]!).views.map((view) => view.id)).toEqual([A]);
	});
	test("a send that comes due offline waits and goes when the connection returns", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		connection(false);
		await later(3000);
		expect(sent).toHaveLength(0);
		connection(true);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(bodyOf(sent[0]!).views[0]!.id).toBe(A);
		await later(5000);
		expect(sent).toHaveLength(1);
	});

	test("a connection that returns before the send is due changes nothing", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		connection(false);
		await later(500);
		connection(true);
		await later(400);
		expect(sent).toHaveLength(0);
		await later(100);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
	});

	test("coming online with nothing waiting sends nothing", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		open();
		connection(false);
		connection(true);
		await later(5000);
		expect(sent).toHaveLength(0);
	});

	test("the changes made offline stay on screen", async () => {
		route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		connection(false);
		await later(3000);
		expect(
			hook.result.current.current.widgets.find(
				(entry) => entry.id === "recent",
			)?.hidden,
		).toBe(true);
	});
});

// AC-F08-20, AC-F08-37
describe("leaving the page (BR-F08-22, D-665, AC-F08-20)", () => {
	test("pagehide with a send waiting sends it at once with keepalive, and not again", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const fetched = vi.spyOn(globalThis, "fetch");
		const hook = open();
		hideRecent(hook);
		await later(300);
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(
			fetched.mock.calls.filter(
				(call) => (call[1] as RequestInit | undefined)?.method === "PUT",
			)[0]![1],
		).toMatchObject({ keepalive: true });
		expect(bodyOf(sent[0]!).views[0]!.id).toBe(A);
		await later(5000);
		expect(sent).toHaveLength(1);
	});

	test("the answer to a pagehide send is never read: the page's copy stays", async () => {
		route(network, "put", "/api/layout", () =>
			ok({ views: [], results: [{ id: A, applied: true }] }),
		);
		const hook = open();
		const before = hook.queryClient.getQueryData(layoutKeys.views());
		hideRecent(hook);
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(500);
		expect(hook.queryClient.getQueryData(layoutKeys.views())).toBe(before);
		expect(hook.result.current.status?.kind).not.toBe("refusal");
	});

	test("a failed pagehide send shows nothing and reads nothing", async () => {
		route(network, "put", "/api/layout", () => refuse(500, "internal"));
		const read = route(network, "get", "/api/layout", () => ok({ views: [] }));
		const hook = open();
		const before = hook.result.current.status;
		hideRecent(hook);
		const afterEdit = hook.result.current.status;
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(2000);
		expect(read).toHaveLength(0);
		expect(hook.result.current.status).toEqual(afterEdit);
		expect(before).toBeNull();
	});

	test("pagehide while a send is on its way does not send it a second time", async () => {
		const first = held();
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			if (index === 0) await first.gate;
			return applied(A);
		});
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(500);
		expect(sent).toHaveLength(1);
		first.release();
		await later(3000);
		expect(sent).toHaveLength(1);
	});

	test("pagehide while a send is on its way sends only a change made after it began", async () => {
		const first = held();
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			if (index === 0) await first.gate;
			return applied(A);
		});
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		act(() => hook.result.current.hide("goals"));
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(bodyOf(sent[1]!).views.map((view) => view.id)).toEqual([A]);
		expect(
			(
				bodyOf(sent[1]!).views[0] as unknown as {
					widgets: { id: string; hidden: boolean }[];
				}
			).widgets.find((entry) => entry.id === "goals")?.hidden,
		).toBe(true);
		// Let the first answer in, so nothing is left running.
		first.release();
		await later(100);
		// Leave nothing to send when the test's page unmounts, so no stale send reaches the next test.
		connection(false);
	});

	test("pagehide with nothing waiting sends nothing", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		open();
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(2000);
		expect(sent).toHaveLength(0);
	});

	test("pagehide offline sends nothing", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		connection(false);
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(2000);
		expect(sent).toHaveLength(0);
	});

	test("going to another page sends a waiting send at once, with keepalive, and keeps its answer for the page's next visit", async () => {
		const stored = {
			...STORED,
			name: "Saved",
			changedAt: "2026-11-02T10:00:00.000Z",
		};
		const sent = route(network, "put", "/api/layout", () =>
			ok({ views: [stored], results: [{ id: A, applied: true }] }),
		);
		const fetched = vi.spyOn(globalThis, "fetch");
		const hook = open();
		hideRecent(hook);
		await later(200);
		hook.unmount();
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(
			fetched.mock.calls.filter(
				(call) => (call[1] as RequestInit | undefined)?.method === "PUT",
			)[0]![1],
		).toMatchObject({ keepalive: true });
		await vi.waitFor(() =>
			expect(hook.queryClient.getQueryData(layoutKeys.views())).toEqual({
				views: [stored],
			}),
		);
		await later(5000);
		expect(sent).toHaveLength(1);
	});

	test("going to another page with nothing waiting sends nothing", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hook.unmount();
		await later(2000);
		expect(sent).toHaveLength(0);
	});

	test("a page left after its change was sent sends nothing more", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		await later(10);
		hook.unmount();
		await later(2000);
		expect(sent).toHaveLength(1);
	});

	test("the pagehide listener goes with the page", async () => {
		const sent = route(network, "put", "/api/layout", () => applied(A));
		const hook = open();
		hook.unmount();
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await later(1000);
		expect(sent).toHaveLength(0);
	});

	test("pagehide while a send is on its way sends another view that changed at the same instant", async () => {
		const SECOND: DashboardView = { ...STORED, id: B, name: "Second" };
		const first = held();
		const sent = route(network, "put", "/api/layout", async (_call, index) => {
			if (index === 0) await first.gate;
			return applied(A, B);
		});
		const hook = open([STORED, SECOND]);
		hideRecent(hook);
		await later(1000);
		await vi.waitFor(() => expect(sent).toHaveLength(1));
		// The other view is changed at the very instant the first one was.
		const sentAt = bodyOf(sent[0]!).views[0]!.changedAt;
		vi.setSystemTime(new Date(sentAt));
		act(() => hook.result.current.done());
		act(() => hook.result.current.select(B));
		hideRecent(hook);
		act(() => {
			window.dispatchEvent(new Event("pagehide"));
		});
		await vi.waitFor(() => expect(sent).toHaveLength(2));
		expect(bodyOf(sent[1]!).views.map((view) => view.id)).toEqual([B]);
		expect(bodyOf(sent[1]!).views[0]!.changedAt).toBe(sentAt);
		first.release();
		await later(100);
		// Leave nothing to send when the test's page unmounts, so no stale send reaches the next test.
		connection(false);
	});
});

test("a change made in a later break in the connection still waits its second", async () => {
	const sent = route(network, "put", "/api/layout", () => applied(A));
	const hook = open();
	hideRecent(hook);
	connection(false);
	await later(3000);
	connection(true);
	await vi.waitFor(() => expect(sent).toHaveLength(1));
	await later(2000);
	connection(false);
	act(() => hook.result.current.hide("goals"));
	await later(500);
	connection(true);
	await later(400);
	expect(sent).toHaveLength(1);
	await later(100);
	await vi.waitFor(() => expect(sent).toHaveLength(2));
});
