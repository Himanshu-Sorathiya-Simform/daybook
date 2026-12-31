import { act, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ApiRequestError } from "@/lib/api/client";
import { subscriptionAnswer, subscriptionItem } from "../../lib/__tests__/fixtures";
import { readSubscriptionDeleteRefusal } from "../../lib/write-errors";
import { renderHookInApp, testClient } from "./helpers";
import { type DialogWriteOptions, useDialogWrite } from "../useDialogWrite";

type Body = { name: string };
type Options = DialogWriteOptions<Body, string>;

const NETFLIX = subscriptionItem("netflix");
const CURRENT = subscriptionAnswer("netflix", { version: 9 });
const BODY: Body = { name: "Netflix India" };

const http = (
	status: number,
	code: string,
	extra: {
		fields?: Record<string, string>;
		details?: Record<string, unknown>;
	} = {},
) => new ApiRequestError("http", { status, code, message: "m", ...extra });
const CONFLICT = http(409, "version_conflict", { details: { current: CURRENT } });

function setup(options: Partial<Options> = {}) {
	const handlers = {
		send: vi.fn<Options["send"]>(async () => "saved"),
		confirmed: vi.fn<Options["confirmed"]>(
			(saved, against, body) =>
				({ saved, against, body }) as unknown as ReturnType<
					Options["confirmed"]
				>,
		),
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFieldsRefused: vi.fn(),
	};
	const queryClient = testClient();
	const invalidate = vi.spyOn(queryClient, "invalidateQueries");
	const view = renderHookInApp(
		() =>
			useDialogWrite<Body, string>({
				isPending: false,
				requestOf: (against, body) => ({
					kind: "change",
					id: against.id,
					body,
				}),
				own: ["name"],
				...handlers,
				...options,
			}),
		{ queryClient },
	);
	const submit = (body = BODY, against = NETFLIX) =>
		act(async () => {
			await view.result.current.submit(body, against);
		});
	return { ...view, ...handlers, invalidate, submit };
}

describe("a write that is confirmed (BR-F05-34)", () => {
	test("reports what was saved over what, then closes", async () => {
		const { submit, send, onSaved, onClose, result } = setup();
		await submit();
		expect(send).toHaveBeenCalledExactlyOnceWith(BODY, NETFLIX);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			saved: "saved",
			against: NETFLIX,
			body: BODY,
		});
		expect(onClose).toHaveBeenCalledOnce();
		expect(result.current.conflictView).toBeNull();
	});

	test("closes even when nobody asked to hear of it", async () => {
		const { submit, onClose } = setup({ onSaved: undefined });
		await submit();
		expect(onClose).toHaveBeenCalledOnce();
	});

	// D-575
	test("two presses send one write", async () => {
		const { result, send, onSaved } = setup();
		await act(async () => {
			await Promise.all([
				result.current.submit(BODY, NETFLIX),
				result.current.submit(BODY, NETFLIX),
			]);
		});
		expect(send).toHaveBeenCalledOnce();
		expect(onSaved).toHaveBeenCalledOnce();
	});
});

describe("a write that is refused", () => {
	test("keeps the dialog open with its line, and a new press starts clean", async () => {
		const send = vi.fn<Options["send"]>();
		send.mockRejectedValueOnce(new ApiRequestError("network"));
		let answer: (saved: string) => void = () => {};
		send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		const { submit, result, onClose, onSaved, onFieldsRefused } = setup({
			send,
		});
		await submit();
		expect(result.current.refusal.failure).toMatch(/could not be saved/);
		expect(onClose).not.toHaveBeenCalled();
		expect(onSaved).not.toHaveBeenCalled();
		expect(onFieldsRefused).not.toHaveBeenCalled();
		let second: Promise<void> = Promise.resolve();
		act(() => {
			second = result.current.submit(BODY, NETFLIX);
		});
		expect(result.current.refusal.failure).toBeNull();
		answer("saved");
		await act(() => second);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("by a field, moves focus to it", async () => {
		const { submit, result, onFieldsRefused, onClose } = setup({
			send: async () => {
				throw http(422, "validation_failed", {
					fields: { name: "Use 60 characters or fewer." },
				});
			},
		});
		await submit();
		expect(result.current.refusal.fields).toEqual({
			name: "Use 60 characters or fewer.",
		});
		expect(onFieldsRefused).toHaveBeenCalledOnce();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("by a field, with nobody to move the focus, still shows it", async () => {
		const { submit, result } = setup({
			onFieldsRefused: undefined,
			send: async () => {
				throw http(422, "validation_failed", {
					fields: { name: "Too long." },
				});
			},
		});
		await submit();
		expect(result.current.refusal.fields).toEqual({ name: "Too long." });
	});

	test("is read the write's own way when it has one", async () => {
		const { submit, result } = setup({
			read: readSubscriptionDeleteRefusal,
			send: async () => {
				throw new ApiRequestError("network");
			},
		});
		await submit();
		expect(result.current.refusal.failure).toMatch(/could not be deleted/);
	});
});

describe("a 409", () => {
	/** A write that meets a 409 first, and is saved after. */
	async function met(options: Partial<Options> = {}) {
		const send = vi.fn<Options["send"]>(async () => "saved");
		send.mockRejectedValueOnce(CONFLICT);
		const view = setup({ send, ...options });
		await view.submit();
		return { ...view, send };
	}

	test("opens the view with the saved Subscription and what to send again", async () => {
		const { result, onClose } = await met();
		expect(result.current.conflictView).toMatchObject({
			conflict: {
				current: CURRENT,
				request: { kind: "change", id: NETFLIX.id, body: BODY },
			},
			isPending: false,
		});
		expect(onClose).not.toHaveBeenCalled();
	});

	test("the view waits while the write is out", async () => {
		const { result } = await met({ isPending: true });
		expect(result.current.conflictView?.isPending).toBe(true);
	});

	test("Keep mine sends the same body against the saved version, then closes", async () => {
		const { result, send, onSaved, onClose } = await met();
		act(() => result.current.conflictView?.onKeepMine());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(send).toHaveBeenCalledTimes(2);
		expect(send).toHaveBeenLastCalledWith(BODY, CURRENT);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			saved: "saved",
			against: CURRENT,
			body: BODY,
		});
	});

	test("Keep theirs sends nothing, reads the page again and closes", async () => {
		const { result, send, onSaved, onClose, invalidate } = await met();
		await act(async () => result.current.conflictView?.onKeepTheirs());
		expect(send).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).toHaveBeenCalledOnce();
		expect(invalidate).toHaveBeenCalled();
		expect(result.current.conflictView).toBeNull();
	});

	test("closing the view keeps the dialog and reads nothing", async () => {
		const { result, onClose, invalidate } = await met();
		act(() => result.current.conflictView?.onClose());
		expect(result.current.conflictView).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
		expect(invalidate).not.toHaveBeenCalled();
	});
});
