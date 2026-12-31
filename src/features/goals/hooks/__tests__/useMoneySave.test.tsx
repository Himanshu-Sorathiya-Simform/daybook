import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { isUuidV7 } from "@/lib/ids";
import { moved } from "../../lib/__tests__/transactions";
import type { Confirmed } from "../../lib/notices";
import { type MoneySaveOptions, useMoneySave } from "../useMoneySave";
import { gate, PATH, READS, rereads, VACATION } from "./writes";

const network = testNetwork();
const TAKE_OUT = `${PATH}/take-out`;
const FIRST = "2026-11-02T06:30:42.500Z";
const SECOND = "2026-11-02T06:31:10.000Z";
const at = (time: string) => vi.setSystemTime(new Date(time));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(FIRST) });
});
afterEach(() => {
	vi.useRealTimers();
});

type Answer = { transactions: { createdAt: string }[] };
const EARLIER =
	"Your earlier try was saved. Check the amounts, and save again only if you want this as well.";
const DONE = {
	kind: "add",
	before: VACATION,
	saved: moved(1, "2026-11-02", 100),
} as const satisfies Confirmed;

function setup(options: Partial<MoneySaveOptions<Answer>> = {}) {
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFields: vi.fn((): string | null => null),
	};
	const view = renderHookInApp(() =>
		useMoneySave<Answer>({
			rowsOf: ({ transactions }) => transactions,
			...handlers,
			...options,
		}),
	);
	const confirm = vi.fn<(answer: Answer) => Confirmed>(() => DONE);
	/** One press of Save, with this amount in the box. */
	const press = (amountMinor: number, hasExpense = false) =>
		act(() =>
			view.result.current.save(({ idOf, now }) => ({
				path: TAKE_OUT,
				body: {
					id: idOf("out"),
					second: idOf("in"),
					again: idOf("out"),
					amountMinor,
					occurredAt: now.toISOString(),
					createdAt: now.toISOString(),
				} as { occurredAt: string; createdAt: string },
				hasExpense,
				confirm,
			})),
		);
	return { ...view, ...handlers, confirm, press };
}
type Sent = { id: string; second: string; again: string; createdAt: string };
const wrote = (createdAt: string) => ok({ transactions: [{ createdAt }] });
const keyOf = (each?: { headers: Headers }) => each?.headers.get("idempotency-key");

describe("useMoneySave (BR-F06-44)", () => {
	test("sends one request at the moment of the press, and confirms its answer", async () => {
		const posts = route(network, "post", TAKE_OUT, () => wrote(FIRST));
		const { press, confirm, onSaved, onClose, queryClient } = setup();
		const read = rereads(queryClient);
		await press(100);
		expect(posts).toHaveLength(1);
		const body = posts[0]?.body as Sent;
		expect(body).toMatchObject({ amountMinor: 100, createdAt: FIRST });
		expect(body).not.toHaveProperty("confirm");
		expect(isUuidV7(body.id)).toBe(true);
		expect(isUuidV7(body.second)).toBe(true);
		expect(body.second).not.toBe(body.id);
		expect(body.again).toBe(body.id);
		expect(isUuidV7(keyOf(posts[0]))).toBe(true);
		expect(confirm).toHaveBeenCalledExactlyOnceWith({
			transactions: [{ createdAt: FIRST }],
		});
		expect(onSaved).toHaveBeenCalledExactlyOnceWith(DONE);
		expect(onClose).toHaveBeenCalledOnce();
		expect(read()).toEqual([...READS.same, ...READS.goalRows]);
	});

	test("an expense among the rows is passed on, for what shows expenses", async () => {
		route(network, "post", TAKE_OUT, () => wrote(FIRST));
		const { press, queryClient } = setup();
		const read = rereads(queryClient);
		await press(100, true);
		expect(read()).toEqual([...READS.same, ...READS.expenseRows]);
	});

	test("nothing to send sends nothing and keeps the dialog", async () => {
		const posts = route(network, "post", TAKE_OUT, () => wrote(FIRST));
		const { result, onClose } = setup();
		await act(() => result.current.save(() => null));
		expect(posts).toHaveLength(0);
		expect(onClose).not.toHaveBeenCalled();
	});

	test("the same values after no answer find what the first press wrote, with the same ids", async () => {
		const posts = route(network, "post", TAKE_OUT, (_request, index) =>
			index === 0 ? refuse(500, "internal") : wrote(FIRST),
		);
		const { press, result, onSaved, onClose } = setup();
		await press(100);
		expect(result.current.failure).toMatch(/^The Goal could not be saved/);
		at(SECOND);
		await press(100);
		const [first, second] = posts.map((each) => each.body as Sent);
		expect(second?.id).toBe(first?.id);
		expect(second?.second).toBe(first?.second);
		expect(second?.createdAt).toBe(SECOND);
		expect(keyOf(posts[1])).not.toBe(keyOf(posts[0]));
		expect(onSaved).toHaveBeenCalledOnce();
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("other values say that the earlier try was saved, and the next Save has new ids (D-708)", async () => {
		const posts = route(network, "post", TAKE_OUT, (_request, index) => {
			if (index === 0) return refuse(500, "internal");
			return wrote(index === 1 ? FIRST : SECOND);
		});
		const { press, result, confirm, onSaved, onClose } = setup();
		await press(100);
		at(SECOND);
		await press(200);
		expect(result.current.failure).toBe(EARLIER);
		expect(confirm).not.toHaveBeenCalled();
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
		await press(200);
		const sent = posts.map((each) => each.body as Sent);
		expect(sent[1]?.id).toBe(sent[0]?.id);
		expect(sent[2]?.id).not.toBe(sent[0]?.id);
		expect(sent[2]?.second).not.toBe(sent[0]?.second);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("an answer with no rows, or of a time no press had, is taken as it is", async () => {
		route(network, "post", TAKE_OUT, (_request, index) =>
			index === 0 ?
				ok({ transactions: [] })
			:	wrote("2026-10-01T00:00:00.000Z"),
		);
		const { press, onSaved } = setup();
		await press(100);
		await press(100);
		expect(onSaved).toHaveBeenCalledTimes(2);
	});

	test("should the server ever call it changed, both sides are the saved Goal", async () => {
		route(network, "post", TAKE_OUT, () =>
			refuse(409, "version_conflict", { details: { current: VACATION } }),
		);
		// The money dialogs have no conflict view: the write waits for another press.
		const { press, onClose, result } = setup();
		await press(100);
		expect(result.current).not.toHaveProperty("conflict");
		expect(result.current.failure).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("its line goes with clearFailure, and a refused box is the dialog's", async () => {
		const FIELDS = { fields: { amountMinor: "Too much." } };
		route(network, "post", TAKE_OUT, (_request, index) =>
			index === 0 ?
				refuse(500, "internal")
			:	refuse(422, "validation_failed", FIELDS),
		);
		const { press, result, onFields } = setup();
		await press(100);
		expect(result.current.failure).not.toBeNull();
		act(() => result.current.clearFailure());
		expect(result.current.failure).toBeNull();
		await press(100);
		expect(onFields).toHaveBeenCalledExactlyOnceWith(FIELDS.fields);
	});

	test("is pending while it is out", async () => {
		const out = gate();
		route(network, "post", TAKE_OUT, async () => {
			await out.passed;
			return wrote(FIRST);
		});
		const { result, onClose, confirm } = setup();
		expect(result.current.isPending).toBe(false);
		act(
			() =>
				void result.current.save(({ now }) => ({
					path: TAKE_OUT,
					body: {
						occurredAt: now.toISOString(),
						createdAt: now.toISOString(),
					},
					hasExpense: false,
					confirm,
				})),
		);
		await vi.waitFor(() => expect(result.current.isPending).toBe(true));
		out.open();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(result.current.isPending).toBe(false);
	});
});
