import { act, waitFor } from "@testing-library/react";
import { delay } from "msw";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
	offline,
	ok,
	refuse,
	renderHookInApp,
	route,
	testClient,
	testNetwork,
	watched,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import { isUuidV7 } from "@/lib/ids";
import { moved } from "../../lib/__tests__/transactions";
import type { Confirmed } from "../../lib/notices";
import { useGoalNotice } from "../useGoalNotice";

const network = testNetwork();
afterEach(() => vi.useRealTimers());

const VACATION = goalItem("vacation");
const ID = VACATION.id;
const OPENING = moved(1, "2026-11-02", 500000);

/** A rename, confirmed at version 4. */
const EDITED: Confirmed = {
	kind: "edit",
	before: VACATION,
	sent: { name: "Japan" },
	saved: {
		goal: goalItem("vacation", { record: { name: "Japan", version: 4 } }),
		transactions: [],
		currency: "INR",
	},
};
const CREATED: Confirmed = {
	kind: "create",
	saved: {
		goal: goalItem("vacation", { record: { version: 1 } }),
		transactions: [OPENING],
		currency: "INR",
	},
};
const CREATED_EMPTY: Confirmed = {
	kind: "create",
	saved: { ...CREATED.saved, transactions: [] },
};
/** The Goal as another device left it. */
const NOW = goalItem("vacation", {
	record: { name: "Goa", color: "pink", version: 9 },
});
const conflict409 = () =>
	refuse(409, "version_conflict", { details: { current: NOW } });
const undone = () => ok({ goals: [], deletedTransactions: 0, currency: "INR" });

function setup(respond: Parameters<typeof route>[3] = undone) {
	const queryClient = testClient();
	const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
	const undos = route(network, "post", "/api/goals/undo", respond);
	const view = renderHookInApp(() => useGoalNotice(GOLDEN_FORMATS), {
		queryClient,
	});
	const now = () => view.result.current;
	const invalidate = vi.spyOn(queryClient, "invalidateQueries");
	return {
		now,
		undos,
		list,
		/** The areas asked to read again. */
		read: () =>
			[
				...new Set(invalidate.mock.calls.map(([to]) => to?.queryKey?.[0])),
			].sort(),
		confirm: (write: Confirmed) => act(() => now().confirm(write)),
		undo: () => act(() => now().undo()),
	};
}

describe("the notice (BR-F06-31)", () => {
	test("none until a write is confirmed, then its text, Goal and Undo", () => {
		const view = setup();
		expect(view.now().notice).toBeNull();
		view.confirm(EDITED);
		expect(view.now().notice).toMatchObject({
			text: "Japan saved.",
			goalId: ID,
			failure: null,
		});
		expect(view.now().notice?.undo).not.toBeNull();
	});

	test("the next write replaces it, with a new id", () => {
		const view = setup();
		view.confirm(EDITED);
		const first = view.now().notice?.id;
		view.confirm(CREATED);
		expect(view.now().notice?.text).toMatch(/^Vacation created\./);
		expect(view.now().notice?.id).not.toBe(first);
	});

	test("Dismiss ends it, and Undo then sends nothing", () => {
		const view = setup();
		view.undo();
		view.confirm(EDITED);
		act(() => view.now().dismiss());
		expect(view.now().notice).toBeNull();
		view.undo();
		expect(view.undos).toHaveLength(0);
	});

	test("it ends at midnight in the profile's zone", () => {
		vi.useFakeTimers();
		// 23:59 in Kolkata.
		vi.setSystemTime(new Date("2026-11-02T18:29:00.000Z"));
		const view = setup();
		view.confirm(EDITED);
		act(() => vi.advanceTimersByTime(59_000));
		expect(view.now().notice).not.toBeNull();
		act(() => vi.advanceTimersByTime(2_000));
		expect(view.now().notice).toBeNull();
	});
});

describe("Undo (BR-F06-32)", () => {
	test("sends the earlier values once, reads again and ends the notice", async () => {
		const view = setup(async () => {
			await delay(150);
			return undone();
		});
		view.confirm(EDITED);
		act(() => {
			view.now().undo();
			view.now().undo();
		});
		await waitFor(() => expect(view.now().isUndoing).toBe(true));
		await waitFor(() => expect(view.now().notice).toBeNull());
		expect(view.now().isUndoing).toBe(false);
		expect(view.undos).toHaveLength(1);
		expect(view.undos[0]?.body).toEqual({
			transactions: [],
			goal: { id: ID, version: 4, previous: { name: "Vacation" } },
		});
		expect(isUuidV7(view.undos[0]?.headers.get("idempotency-key") ?? "")).toBe(
			true,
		);
		expect(view.list.fetches()).toBe(1);
	});

	test("a create's takes back its opening amount too", async () => {
		const view = setup();
		view.confirm(CREATED);
		view.undo();
		await waitFor(() => expect(view.now().notice).toBeNull());
		expect(view.undos[0]?.body).toEqual({
			transactions: [{ id: OPENING.id, version: 1 }],
			goal: { id: ID, version: 1, previous: null },
		});
	});

	test.each([
		[
			500,
			"internal",
			"The Goal could not be saved. Check your connection and try again.",
			0,
		],
		[404, "not_found", "This Goal was deleted on another device.", 1],
		[422, "validation_failed", "This change can't be undone any more.", 1],
		[409, "has_dependents", "m", 1],
		[
			409,
			"version_conflict",
			"This was changed on another device, so it can't be undone.",
			1,
		],
	])(
		"a %i %s: the notice says why, with no Undo left",
		async (status, code, text, reads) => {
			const view = setup(() => refuse(status, code));
			view.confirm(EDITED);
			view.undo();
			await waitFor(() => expect(view.now().notice?.failure).toBe(text));
			expect(view.now().notice?.undo).toBeNull();
			await waitFor(() => expect(view.list.fetches()).toBe(reads));
			view.undo();
			expect(view.undos).toHaveLength(1);
		},
	);

	// Before M5 nothing queues (D-241).
	test("offline it is tried at once, not kept for later", async () => {
		const view = setup(() => refuse(500, "internal"));
		view.confirm(EDITED);
		const online = offline();
		view.undo();
		await waitFor(() => expect(view.now().notice?.failure).not.toBeNull());
		online();
		expect(view.undos).toHaveLength(1);
	});

	test.each<[string, Confirmed, () => Response, string[]]>([
		["an edit's", EDITED, undone, ["dashboard", "goals"]],
		[
			"a create's",
			CREATED_EMPTY,
			undone,
			["dashboard", "goals", "me", "profile"],
		],
		[
			"one with money",
			CREATED,
			undone,
			["dashboard", "goals", "me", "profile", "transactions"],
		],
		[
			"one out of date",
			EDITED,
			() => refuse(404, "not_found"),
			["dashboard", "goals", "me", "profile", "transactions"],
		],
	])("%s reads again what changed", async (_name, write, answer, roots) => {
		const view = setup(answer);
		view.confirm(write);
		view.undo();
		await waitFor(() => expect(view.now().notice?.undo ?? null).toBeNull());
		await waitFor(() => expect(view.read()).toEqual(roots));
	});

	test("a 401 leaves the notice, and Undo can be pressed again", async () => {
		const view = setup((_request, index) =>
			index === 0 ? refuse(401, "unauthenticated") : undone(),
		);
		view.confirm(EDITED);
		view.undo();
		await waitFor(() => expect(view.undos).toHaveLength(1));
		await waitFor(() => expect(view.now().isUndoing).toBe(false));
		expect(view.now().notice).toMatchObject({ failure: null });
		view.undo();
		await waitFor(() => expect(view.now().notice).toBeNull());
		expect(view.undos).toHaveLength(2);
	});

	test.each([
		["fails", () => refuse(500, "internal")],
		["succeeds", undone],
		["conflicts", conflict409],
	])(
		"one that %s after a newer write leaves that one's notice alone",
		async (_name, answer) => {
			const view = setup(async () => {
				await delay(150);
				return answer();
			});
			view.confirm(EDITED);
			view.undo();
			await waitFor(() => expect(view.now().isUndoing).toBe(true));
			view.confirm(CREATED);
			await waitFor(() => expect(view.now().isUndoing).toBe(false));
			expect(view.now().notice).toMatchObject({
				text: expect.stringMatching(/created/),
				failure: null,
			});
			expect(view.now().conflict).toBeNull();
		},
	);
});

describe("an Undo that meets a change (BR-F06-29)", () => {
	async function meet(
		write: Confirmed,
		next: () => Response | Promise<Response> = undone,
	) {
		const view = setup((_request, index) =>
			index === 0 ? conflict409() : next(),
		);
		view.confirm(write);
		view.undo();
		await waitFor(() => expect(view.now().conflict).not.toBeNull());
		return { ...view, conflict: () => view.now().conflict! };
	}

	test("the earlier values over the Goal saved now", async () => {
		const { conflict, now } = await meet(EDITED);
		expect(conflict().current).toEqual(NOW);
		// Only the name goes back: the other device's color stays.
		expect(conflict().yours).toMatchObject({ name: "Vacation", color: "pink" });
		expect(conflict().isDelete).toBe(false);
		expect(conflict().line).toBe(
			"Keep mine puts the Goal back as it was before your change.",
		);
		expect(now().notice).toMatchObject({ failure: null });
	});

	test("Keep mine sends the same Undo at the saved version", async () => {
		const { conflict, now, undos } = await meet(EDITED);
		act(() => conflict().onKeepMine());
		await waitFor(() => expect(now().notice).toBeNull());
		expect(now().conflict).toBeNull();
		expect(undos[1]?.body).toEqual({
			transactions: [],
			goal: { id: ID, version: 9, previous: { name: "Vacation" } },
		});
		expect(undos[1]?.headers.get("idempotency-key")).not.toBe(
			undos[0]?.headers.get("idempotency-key"),
		);
	});

	test("Keep mine that fails closes the view, and the notice says why", async () => {
		const { conflict, now } = await meet(EDITED, () => refuse(500, "internal"));
		act(() => conflict().onKeepMine());
		await waitFor(() =>
			expect(now().notice?.failure).toMatch(/could not be saved/),
		);
		expect(now().conflict).toBeNull();
	});

	test("Keep theirs sends nothing, reads again and ends the notice", async () => {
		const { conflict, now, undos, list, read } = await meet(EDITED);
		act(() => conflict().onKeepTheirs());
		await waitFor(() => expect(list.fetches()).toBe(1));
		expect(read()).toEqual(["dashboard", "goals", "me"]);
		expect(now().notice).toBeNull();
		expect(now().conflict).toBeNull();
		expect(undos).toHaveLength(1);
	});

	test("closing the view keeps the notice and its Undo", async () => {
		const { conflict, now, undo, undos } = await meet(EDITED);
		act(() => conflict().onClose());
		expect(now().conflict).toBeNull();
		expect(now().notice?.undo).not.toBeNull();
		undo();
		await waitFor(() => expect(now().notice).toBeNull());
		expect(undos[1]?.body).toMatchObject({ goal: { version: 4 } });
	});

	test("a create's asks before it deletes, naming its opening amount", async () => {
		const { conflict, now, undos } = await meet(CREATED);
		expect(conflict().isDelete).toBe(true);
		expect(conflict().yours).toEqual(NOW);
		expect(conflict().line).toBe(
			"Its opening amount goes back to your unallocated savings.",
		);
		act(() => conflict().onKeepMine());
		await waitFor(() => expect(now().notice).toBeNull());
		expect(undos[1]?.body).toEqual({
			transactions: [{ id: OPENING.id, version: 1 }],
			goal: { id: ID, version: 9, previous: null },
		});
	});

	test("without an opening amount there is no such line", async () => {
		const { conflict } = await meet(CREATED_EMPTY);
		expect(conflict().isDelete).toBe(true);
		expect(conflict().line).toBeNull();
	});
});

describe("a write with no dialog that was refused (BR-F06-09)", () => {
	test("its reason is the notice, about its Goal, with no Undo", () => {
		const view = setup();
		view.confirm(EDITED);
		const first = view.now().notice?.id;
		act(() => view.now().fail(ID, "You are offline. Connect to save."));
		expect(view.now().notice).toMatchObject({
			goalId: ID,
			text: "You are offline. Connect to save.",
			failure: "You are offline. Connect to save.",
			undo: null,
		});
		expect(view.now().notice?.id).not.toBe(first);
		view.undo();
		expect(view.undos).toHaveLength(0);
		act(() => view.now().dismiss());
		expect(view.now().notice).toBeNull();
	});

	test("the next write takes its place", () => {
		const view = setup();
		act(() => view.now().fail(ID, "Not now."));
		view.confirm(EDITED);
		expect(view.now().notice).toMatchObject({
			text: "Japan saved.",
			failure: null,
		});
	});
});

describe("Undo of a state change (BR-F06-32)", () => {
	const ENDED = "2026-11-02T06:30:42.500Z";
	const archived = goalItem("vacation", {
		record: { state: "archived", archivedAt: ENDED, version: 4 },
	});
	const OUT = moved(2, "2026-11-02", -500000);
	const ARCHIVED: Confirmed = {
		kind: "archive",
		before: VACATION,
		saved: { goal: archived, transactions: [OUT], currency: "INR" },
		canUndo: true,
	};

	test("puts the state and the money back in one request", async () => {
		const view = setup();
		view.confirm(ARCHIVED);
		view.undo();
		await waitFor(() => expect(view.now().notice).toBeNull());
		expect(view.undos[0]?.body).toEqual({
			transactions: [{ id: OUT.id, version: 1 }],
			goal: {
				id: ID,
				version: 4,
				previous: {
					state: "active",
					completedAt: null,
					completedMinor: null,
					archivedAt: null,
				},
			},
		});
		expect(view.read()).toContain("me");
	});

	test("without a place to put it back in, nothing is sent", () => {
		const view = setup();
		view.confirm({ ...ARCHIVED, canUndo: false });
		view.undo();
		expect(view.now().notice?.undo).toBeNull();
		expect(view.undos).toHaveLength(0);
	});

	test("no free place any more: the notice says so", async () => {
		const message = "Free includes 3 active Goals.";
		const view = setup(() => refuse(403, "premium_required", { message }));
		view.confirm(ARCHIVED);
		view.undo();
		await waitFor(() => expect(view.now().notice?.failure).toBe(message));
		expect(view.now().notice?.undo).toBeNull();
	});

	test("changed since: the view compares the state it would have with the one saved", async () => {
		const current = goalItem("vacation", {
			record: {
				name: "Goa",
				state: "archived",
				archivedAt: ENDED,
				version: 9,
			},
		});
		const view = setup((_seen, index) =>
			index === 0 ?
				refuse(409, "version_conflict", { details: { current } })
			:	undone(),
		);
		view.confirm(ARCHIVED);
		view.undo();
		await waitFor(() => expect(view.now().conflict).not.toBeNull());
		expect(view.now().conflict).toMatchObject({
			yours: { name: "Goa", state: "active" },
			current: { state: "archived" },
			isDelete: false,
			line: "Keep mine puts the Goal back as it was before your change.",
		});
		act(() => view.now().conflict?.onKeepMine());
		await waitFor(() => expect(view.now().notice).toBeNull());
		expect(view.undos[1]?.body).toMatchObject({ goal: { version: 9 } });
	});
});
