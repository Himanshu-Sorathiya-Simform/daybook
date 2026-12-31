import { act, waitFor } from "@testing-library/react";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { QUERY_ROOTS } from "@/lib/api/query-keys";
import type { TransactionCreateInput } from "@/lib/transactions/schemas";
import { idOf, row } from "../../lib/__tests__/fixtures";
import type { EntryLocale } from "../../lib/entry";
import { transactionKeys } from "../../lib/keys";
import { useEntrySave } from "../useEntrySave";
import { useEntryWrite } from "../useEntryWrite";
import { ok, refuse, renderHookInApp, route } from "./helpers";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => network.resetHandlers());
afterAll(() => network.close());

const LOCALE: EntryLocale = {
	currency: "INR",
	numberLocale: "en-IN",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
};

const BODY: TransactionCreateInput = {
	id: "0192f0c4-7a1e-7c3b-9d2a-5b8e1f0a1c01",
	type: "expense",
	amountMinor: 64000,
	currency: "INR",
	occurredAt: "2026-10-19T16:45:00Z",
	occurredOn: "2026-10-19",
	createdAt: "2026-10-19T16:46:12Z",
	category: "food",
	payee: "Swiggy",
	description: null,
	note: null,
};
const EDITING = row({ id: idOf(21), version: 1 });
const PATH = `/api/transactions/${EDITING.id}`;
const CHANGE = { amountMinor: 310000, currency: "INR" } as const;

function setup(editing: typeof EDITING | null = null) {
	const handlers = {
		onEdited: vi.fn(),
		onGone: vi.fn(),
		onClose: vi.fn(),
		onFieldsRefused: vi.fn(),
	};
	const view = renderHookInApp(() => {
		const write = useEntryWrite({
			isShown: () => true,
			editing,
			locale: LOCALE,
			onClose: handlers.onClose,
			onFieldsRefused: handlers.onFieldsRefused,
		});
		const saving = useEntrySave({
			write,
			editing,
			locale: LOCALE,
			onEdited: handlers.onEdited,
			onGone: handlers.onGone,
			onClose: handlers.onClose,
		});
		return { ...write, ...saving };
	});
	return { ...view, ...handlers };
}

describe("useEntrySave, a create (BR-F03-21)", () => {
	test("posts the body and answers the saved row", async () => {
		const posts = route(network, "post", "/api/transactions", () =>
			ok(row({ id: BODY.id }), 201),
		);
		const { result } = setup();
		let saved: unknown;
		await act(async () => {
			saved = await result.current.sendCreate(BODY);
		});
		expect(posts).toHaveLength(1);
		expect(posts[0]?.body).toMatchObject({
			payee: "Swiggy",
			amountMinor: 64000,
		});
		expect(saved).toMatchObject({ id: BODY.id });
	});

	test("a second press while one is out sends nothing", async () => {
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const posts = route(network, "post", "/api/transactions", async () => {
			await held;
			return ok(row({ id: BODY.id }), 201);
		});
		const { result } = setup();
		let first: Promise<unknown> = Promise.resolve();
		let second: unknown;
		await act(async () => {
			first = result.current.sendCreate(BODY);
			second = await result.current.sendCreate(BODY);
		});
		expect(second).toBeNull();
		release();
		await act(async () => {
			await first;
		});
		expect(posts).toHaveLength(1);
	});

	test("a 422 puts its message under its field, asks for focus and answers null", async () => {
		route(network, "post", "/api/transactions", () =>
			refuse(422, "validation_failed", {
				fields: { amountMinor: "Too big." },
			}),
		);
		const { result, onFieldsRefused } = setup();
		let saved: unknown = "unset";
		await act(async () => {
			saved = await result.current.sendCreate(BODY);
		});
		expect(saved).toBeNull();
		expect(result.current.server.amount).toBe("Too big.");
		expect(onFieldsRefused).toHaveBeenCalledOnce();
	});

	test("a failed request is one line, and a new press starts clean", async () => {
		route(network, "post", "/api/transactions", () =>
			refuse(500, "internal_error"),
		);
		const { result } = setup();
		await act(async () => {
			await result.current.sendCreate(BODY);
		});
		expect(result.current.failure).toBe("Your change wasn't saved. Try again.");
		act(() => result.current.reset());
		expect(result.current.failure).toBeNull();
		expect(result.current.server).toEqual({});
	});

	test("clear drops one field's message", async () => {
		route(network, "post", "/api/transactions", () =>
			refuse(422, "validation_failed", {
				fields: { amountMinor: "Too big.", payee: "Too long." },
			}),
		);
		const { result } = setup();
		await act(async () => {
			await result.current.sendCreate(BODY);
		});
		act(() => result.current.clear("amount"));
		expect(result.current.server).toEqual({ payee: "Too long." });
	});
});

describe("useEntrySave, an edit (BR-F03-23 to BR-F03-25)", () => {
	test("patches at the row's version, reports it and closes", async () => {
		const patches = route(network, "patch", PATH, () =>
			ok({ ...EDITING, amountMinor: 310000, version: 2 }),
		);
		const { result, onEdited, onClose } = setup(EDITING);
		await act(async () => {
			await result.current.sendEdit(CHANGE, 1);
		});
		expect(patches[0]?.headers.get("if-match")).toBe('"1"');
		expect(onEdited).toHaveBeenCalledWith(
			expect.objectContaining({ version: 2 }),
		);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("a 409 opens the conflict view, which stays over the dialog", async () => {
		const current = { ...EDITING, amountMinor: 99900, version: 2 };
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current } }),
		);
		const { result, onClose } = setup(EDITING);
		await act(async () => {
			await result.current.sendEdit(CHANGE, 1);
		});
		expect(result.current.conflict?.current).toEqual(current);
		expect(result.current.conflict?.change).toEqual(CHANGE);
		expect(onClose).not.toHaveBeenCalled();
		act(() => result.current.closeConflict());
		expect(result.current.conflict).toBeNull();
	});

	test("Keep theirs closes the view and the dialog", async () => {
		const current = { ...EDITING, version: 2 };
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current } }),
		);
		const { result, onClose } = setup(EDITING);
		await act(async () => {
			await result.current.sendEdit(CHANGE, 1);
		});
		act(() => result.current.keepTheirs(current));
		expect(result.current.conflict).toBeNull();
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("a 404 says the row is gone and closes the dialog", async () => {
		route(network, "patch", PATH, () => refuse(404, "not_found"));
		const { result, onGone, onClose } = setup(EDITING);
		await act(async () => {
			await result.current.sendEdit(CHANGE, 1);
		});
		expect(onGone).toHaveBeenCalledWith(EDITING.id);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("a failed request keeps the dialog open with its line", async () => {
		route(network, "patch", PATH, () => refuse(500, "internal_error"));
		const { result, onClose } = setup(EDITING);
		await act(async () => {
			await result.current.sendEdit(CHANGE, 1);
		});
		expect(result.current.failure).toBe("Your change wasn't saved. Try again.");
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("while a save is out, and after it ends", () => {
	/** An answer held until `release`. */
	function hold(method: "post" | "patch", path: string, answer: () => Response) {
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const seen = route(network, method, path, async () => {
			await held;
			return answer();
		});
		return { seen, release: () => release() };
	}

	test("busy covers a create and an edit; isEditing only the edit", async () => {
		const create = hold("post", "/api/transactions", () =>
			ok(row({ id: BODY.id }), 201),
		);
		const first = setup();
		let out: Promise<unknown> = Promise.resolve();
		act(() => {
			out = first.result.current.sendCreate(BODY);
		});
		await waitFor(() => expect(first.result.current.busy).toBe(true));
		expect(first.result.current.isEditing).toBe(false);
		create.release();
		await act(async () => void (await out));
		await waitFor(() => expect(first.result.current.busy).toBe(false));

		const edit = hold("patch", PATH, () => ok({ ...EDITING, version: 2 }));
		const second = setup(EDITING);
		act(() => {
			out = second.result.current.sendEdit(CHANGE, 1);
		});
		await waitFor(() => expect(second.result.current.busy).toBe(true));
		expect(second.result.current.isEditing).toBe(true);
		edit.release();
		await act(async () => void (await out));
	});

	test("a second press of an edit sends nothing and closes nothing", async () => {
		const edit = hold("patch", PATH, () => ok({ ...EDITING, version: 2 }));
		const { result, onEdited, onClose } = setup(EDITING);
		let first: Promise<unknown> = Promise.resolve();
		await act(async () => {
			first = result.current.sendEdit(CHANGE, 1);
			await result.current.sendEdit(CHANGE, 1);
		});
		expect(onEdited).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
		edit.release();
		await act(async () => void (await first));
		expect(edit.seen).toHaveLength(1);
		expect(onEdited).toHaveBeenCalledOnce();
		expect(onClose).toHaveBeenCalledOnce();
	});

	test.each([
		["a save that works", () => ok({ ...EDITING, version: 3 }), true],
		["a save that fails", () => refuse(500, "internal_error"), false],
	])(
		"%s after a conflict closes the conflict view",
		async (_what, answer, closes) => {
			route(network, "patch", PATH, (_request, index) =>
				index === 0 ?
					refuse(409, "version_conflict", {
						details: { current: { ...EDITING, version: 2 } },
					})
				:	answer(),
			);
			const { result, onClose } = setup(EDITING);
			await act(async () => void (await result.current.sendEdit(CHANGE, 1)));
			expect(result.current.conflict).not.toBeNull();
			await act(async () => void (await result.current.sendEdit(CHANGE, 2)));
			expect(result.current.conflict).toBeNull();
			expect(onClose).toHaveBeenCalledTimes(closes ? 1 : 0);
		},
	);

	test.each([
		["subscription", true],
		["manual", false],
	] as const)(
		"a %s row found deleted leaves every list, and Subscriptions refresh: %s",
		async (source, refreshes) => {
			const gone = { ...EDITING, source };
			route(network, "patch", PATH, () => refuse(404, "not_found"));
			const { result, queryClient } = setup(gone);
			const names = [QUERY_ROOTS.subscriptions, "list"];
			queryClient.setQueryData(names, { seeded: true });
			queryClient.setQueryData(transactionKeys.facets({}), { seeded: true });
			await act(async () => void (await result.current.sendEdit(CHANGE, 1)));
			expect(
				queryClient.getQueryState(transactionKeys.facets({}))?.isInvalidated,
			).toBe(true);
			expect(queryClient.getQueryState(names)?.isInvalidated).toBe(refreshes);
			expect(result.current.failure).toBeNull();
		},
	);
});
