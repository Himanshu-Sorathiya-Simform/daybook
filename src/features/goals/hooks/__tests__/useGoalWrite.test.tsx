import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
	refuse,
	renderHookInApp,
	route,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { apiFetch } from "@/lib/api/client";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import type { GoalItem } from "@/lib/goals/answers";
import { EarlierTryError, RefusedError } from "../../lib/write-errors";
import { type GoalWriteOptions, useGoalWrite } from "../useGoalWrite";
import { CHANGED, gate, READS, rereads, VACATION } from "./writes";

const network = testNetwork();

const FAILED =
	"The Goal could not be saved. Check your connection and try again. Your changes are still here.";
const EARLIER =
	"Your earlier try was saved. Check the amounts, and save again only if you want this as well.";
const GONE = "This Goal was deleted on another device.";

function setup(options: Partial<GoalWriteOptions<string>> = {}) {
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFields: vi.fn((): string | null => null),
	};
	const view = renderHookInApp(() =>
		useGoalWrite<string>({ ...handlers, ...options }),
	);
	const read = rereads(view.queryClient);
	const over = vi.fn((current: GoalItem) => ({ ...current, name: "Yours" }));
	const submit = (
		send: (current: GoalItem | null) => Promise<string>,
		isDelete?: boolean,
	) =>
		act(() =>
			view.result.current.submit({
				send,
				over,
				...(isDelete === undefined ? {} : { isDelete }),
			}),
		);
	return { ...view, ...handlers, read, over, submit };
}

/** A request the server refuses with this answer. */
function refused(...answer: Parameters<typeof refuse>) {
	route(network, "post", "/api/goals", () => refuse(...answer));
	return () => apiFetch<string>("/api/goals", { method: "POST", body: {} });
}
const conflict = () =>
	refused(409, "version_conflict", { details: { current: CHANGED } });

describe("a confirmed write", () => {
	test("reports itself, closes the dialog and leaves no line", async () => {
		const { submit, onSaved, onClose, result, read } = setup();
		await submit(() => Promise.resolve("saved"));
		expect(onSaved).toHaveBeenCalledExactlyOnceWith("saved");
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved.mock.invocationCallOrder[0]).toBeLessThan(
			onClose.mock.invocationCallOrder[0]!,
		);
		expect(result.current.failure).toBeNull();
		expect(result.current.conflict).toBeNull();
		expect(read()).toEqual([]);
	});

	test("the first send is against the Goal as the dialog opened", async () => {
		const send = vi.fn(() => Promise.resolve("saved"));
		const { submit } = setup();
		await submit(send);
		expect(send).toHaveBeenCalledExactlyOnceWith(null);
	});

	test("pressed twice in a frame it is sent once (D-575)", async () => {
		const out = gate();
		const send = vi.fn(() => out.passed.then(() => "saved"));
		const { result, over, onSaved } = setup();
		await act(async () => {
			const first = result.current.submit({ send, over });
			const second = result.current.submit({ send, over });
			out.open();
			await Promise.all([first, second]);
		});
		expect(send).toHaveBeenCalledOnce();
		expect(onSaved).toHaveBeenCalledOnce();
	});
});

describe("a refusal keeps the dialog open", () => {
	test("no answer is the dialog's own line, and nothing is read again", async () => {
		const { submit, result, onClose, onSaved, onFields, read } = setup();
		await submit(refused(500, "internal"));
		expect(result.current.failure).toBe(FAILED);
		expect(onClose).not.toHaveBeenCalled();
		expect(onSaved).not.toHaveBeenCalled();
		expect(onFields).not.toHaveBeenCalled();
		expect(read()).toEqual([]);
	});

	test("in the words the dialog gave for it", async () => {
		const { submit, result } = setup({ failedText: "Not deleted." });
		await submit(refused(500, "internal"));
		expect(result.current.failure).toBe("Not deleted.");
	});

	test("the line goes with the next press, and with clearFailure", async () => {
		const { submit, result, over } = setup();
		const out = gate();
		await submit(refused(500, "internal"));
		let pending: Promise<void>;
		act(() => {
			pending = result.current.submit({
				send: () => out.passed.then(() => "saved"),
				over,
			});
		});
		expect(result.current.failure).toBeNull();
		await act(async () => {
			out.open();
			await pending;
		});
		await submit(refused(500, "internal"));
		expect(result.current.failure).toBe(FAILED);
		act(() => result.current.clearFailure());
		expect(result.current.failure).toBeNull();
	});

	test("messages go under their boxes, and the page, which is behind, reads again", async () => {
		const { submit, result, onFields, read } = setup();
		await submit(
			refused(422, "validation_failed", { fields: { name: "Too long." } }),
		);
		expect(onFields).toHaveBeenCalledExactlyOnceWith({ name: "Too long." });
		expect(result.current.failure).toBeNull();
		expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
	});

	test("a message no box takes is the dialog's own line", async () => {
		const { submit, result } = setup({ onFields: () => "Of no box." });
		await submit(refused(422, "validation_failed", { fields: { x: "?" } }));
		expect(result.current.failure).toBe("Of no box.");
	});

	test("a Goal deleted elsewhere says so, and the count is read again", async () => {
		const { submit, result, read, onClose } = setup();
		await submit(refused(404, "not_found"));
		expect(result.current.failure).toBe(GONE);
		expect(read()).toEqual([...READS.count, ...READS.goalRows]);
		expect(onClose).not.toHaveBeenCalled();
	});

	test("a state that no longer allows it says why, and the page reads again", async () => {
		const { submit, result, read } = setup();
		await submit(() => Promise.reject(new RefusedError("Already archived.")));
		expect(result.current.failure).toBe("Already archived.");
		expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
	});

	test("one the app answers itself, such as a session that ended, says nothing here", async () => {
		const { submit, result, read, onClose } = setup();
		await submit(refused(401, "unauthorized"));
		expect(result.current.failure).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
		expect(read()).toEqual([]);
	});

	test("a write without a dialog hears its line instead", async () => {
		const onFailure = vi.fn();
		const { submit, result } = setup({ onFailure });
		await submit(refused(500, "internal"));
		expect(onFailure).toHaveBeenCalledExactlyOnceWith(FAILED);
		expect(result.current.failure).toBeNull();
	});

	test("and hears nothing when every message had its box", async () => {
		const onFailure = vi.fn();
		const { submit } = setup({ onFailure });
		await submit(refused(422, "validation_failed", { fields: { name: "x" } }));
		expect(onFailure).not.toHaveBeenCalled();
	});
});

describe("an earlier try that was saved (D-708)", () => {
	const earlier = () => Promise.reject(new EarlierTryError());

	test("asks for new ids, says so, and the page reads again", async () => {
		const onRepeat = vi.fn();
		const { submit, result, read, onClose } = setup({ onRepeat });
		await submit(earlier);
		expect(onRepeat).toHaveBeenCalledOnce();
		expect(result.current.failure).toBe(EARLIER);
		expect(onClose).not.toHaveBeenCalled();
		expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
	});

	test("the server's own refusal of an id says the same to a dialog that can take new ones", async () => {
		const { submit, result } = setup({ onRepeat: () => {} });
		await submit(
			refused(409, "id_conflict", { message: "The server's words." }),
		);
		expect(result.current.failure).toBe(EARLIER);
	});

	test("and in the server's words to one that cannot", async () => {
		const { submit, result, read } = setup();
		await submit(
			refused(409, "id_conflict", { message: "The server's words." }),
		);
		expect(result.current.failure).toBe("The server's words.");
		expect(read()).toEqual([...READS.state, ...READS.expenseRows]);
	});
});

describe("no free place (BR-F06-30)", () => {
	const limit = () =>
		refused(403, "premium_required", { message: "3 Goals can be active." });

	test("the popover opens once the Goals were read again, with no line", async () => {
		const seen: unknown[] = [];
		const view = setup({ onLimit: () => seen.push(...view.read()) });
		await view.submit(limit());
		// The app itself reads the plan again after any such refusal.
		expect(seen).toEqual([QUERY_ROOTS.me, ...READS.count]);
		expect(view.result.current.failure).toBeNull();
		expect(view.read()).toEqual([]);
		expect(view.onClose).not.toHaveBeenCalled();
	});

	test("without a popover it is a line, and no Goals are read again", async () => {
		const { submit, result, read } = setup();
		await submit(limit());
		expect(result.current.failure).toBe("3 Goals can be active.");
		expect(read()).toEqual([QUERY_ROOTS.me]);
	});

	test("another refusal never opens the popover", async () => {
		const onLimit = vi.fn();
		const { submit } = setup({ onLimit });
		await submit(refused(500, "internal"));
		expect(onLimit).not.toHaveBeenCalled();
	});
});

describe("a Goal that changed on another device (BR-F06-29)", () => {
	test("shows the saved Goal beside what the change would leave of it", async () => {
		const { submit, result, onClose, read, over } = setup();
		await submit(conflict());
		expect(result.current.conflict).toMatchObject({
			current: { id: VACATION.id, version: 9, name: "Goa trip" },
			yours: { name: "Yours" },
			line: "Keep mine saves your change to the Goal as it is saved now.",
			isDelete: false,
		});
		expect(result.current.conflict).not.toHaveProperty("deleteIntro");
		expect(over.mock.calls[0]?.[0]).toMatchObject({ version: 9 });
		expect(result.current.failure).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
		expect(read()).toEqual([]);
	});

	test("a delete asks its own question", async () => {
		const { submit, result } = setup();
		await submit(conflict(), true);
		expect(result.current.conflict).toMatchObject({
			line: null,
			isDelete: true,
			deleteIntro:
				"It changed after you chose to delete it. Delete it anyway, or keep it as it is saved now.",
		});
	});

	test("Keep mine sends it against the saved Goal, and a confirmed one closes both", async () => {
		const { submit, result, onSaved, onClose } = setup();
		const first = conflict();
		const send = vi.fn((current: GoalItem | null) =>
			current === null ? first() : Promise.resolve("kept"),
		);
		await submit(send);
		await act(async () => result.current.conflict?.onKeepMine());
		expect(send).toHaveBeenCalledTimes(2);
		expect(send.mock.calls[1]?.[0]).toMatchObject({ version: 9 });
		expect(onSaved).toHaveBeenCalledExactlyOnceWith("kept");
		expect(onClose).toHaveBeenCalledOnce();
		expect(result.current.conflict).toBeNull();
	});

	test("Keep mine that fails goes back to the dialog, with its line", async () => {
		const { submit, result, onClose } = setup();
		const first = conflict();
		await submit((current) =>
			current === null ? first() : (
				Promise.reject(new RefusedError("Already archived."))
			),
		);
		await act(async () => result.current.conflict?.onKeepMine());
		await vi.waitFor(() =>
			expect(result.current.failure).toBe("Already archived."),
		);
		expect(result.current.conflict).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("Keep theirs closes both, sends nothing, and the page reads the Goals again", async () => {
		const { submit, result, onSaved, onClose, read } = setup();
		await submit(conflict());
		act(() => result.current.conflict?.onKeepTheirs());
		expect(read()).toEqual(READS.state);
		expect(result.current.conflict).toBeNull();
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("closing the view goes back to the dialog", async () => {
		const { submit, result, onClose, read } = setup();
		await submit(conflict());
		act(() => result.current.conflict?.onClose());
		expect(result.current.conflict).toBeNull();
		expect(result.current.failure).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
		expect(read()).toEqual([]);
	});
});
