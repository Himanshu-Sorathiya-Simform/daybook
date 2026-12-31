import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { isUuidV7 } from "@/lib/ids";
import {
	changedAnswer,
	subscriptionAnswer,
	subscriptionItem,
} from "../../lib/__tests__/fixtures";
import { ok, refuse, renderHookInApp, route, testNetwork } from "./helpers";
import { type EditKind, useEditWrite } from "../useEditWrite";

const network = testNetwork();

const NETFLIX = subscriptionItem("netflix", { version: 4 });
const PATH = `/api/subscriptions/${NETFLIX.id}`;
const BODY = { name: "Netflix India", changedAt: "2026-11-02T06:30:00.000Z" };
const SAVED = changedAnswer(subscriptionAnswer("netflix", { version: 5 }));

function setup(kind: EditKind = "edit") {
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onFieldsRefused: vi.fn(),
	};
	const view = renderHookInApp(() =>
		useEditWrite({ kind, own: ["name"], ...handlers }),
	);
	const submit = () =>
		act(async () => {
			await view.result.current.submit(BODY, NETFLIX);
		});
	return { ...view, ...handlers, submit };
}

describe("useEditWrite (BR-F05-34)", () => {
	test("sends one PATCH at the version it was opened at, with a key of its own", async () => {
		const patches = route(network, "patch", PATH, () => ok(SAVED));
		const { submit } = setup();
		await submit();
		await submit();
		expect(patches).toHaveLength(2);
		expect(patches[0]?.body).toEqual(BODY);
		expect(patches[0]?.headers.get("if-match")).toBe('"4"');
		const keys = patches.map((each) => each.headers.get("idempotency-key"));
		expect(keys.every(isUuidV7)).toBe(true);
		expect(keys[0]).not.toBe(keys[1]);
	});

	test.each(["edit", "cancel", "resume", "pause"] as const)(
		"a confirmed %s says what it was, before, after and as sent",
		async (kind) => {
			route(network, "patch", PATH, () => ok(SAVED));
			const { submit, onSaved, onClose } = setup(kind);
			await submit();
			expect(onSaved).toHaveBeenCalledExactlyOnceWith({
				kind,
				before: NETFLIX,
				saved: SAVED,
				sent: BODY,
			});
			expect(onClose).toHaveBeenCalledOnce();
		},
	);

	test("a refused field is shown under it, and asks for the focus", async () => {
		route(network, "patch", PATH, () =>
			refuse(422, "validation_failed", {
				message: "m",
				fields: { name: "Too long." },
			}),
		);
		const { submit, result, onFieldsRefused, onClose } = setup();
		await submit();
		expect(result.current.refusal.fields).toEqual({ name: "Too long." });
		expect(onFieldsRefused).toHaveBeenCalledOnce();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("a 409 keeps the same change to send again", async () => {
		const current = subscriptionAnswer("netflix", { version: 9 });
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { message: "m", details: { current } }),
		);
		const { submit, result } = setup();
		await submit();
		expect(result.current.conflictView?.conflict).toEqual({
			current,
			request: { kind: "change", id: NETFLIX.id, body: BODY },
		});
		expect(result.current.conflictView?.isPending).toBe(false);
	});

	test("the view waits while Keep mine is out", async () => {
		let answer = () => {};
		const held = new Promise<void>((resolve) => (answer = resolve));
		const patches = route(network, "patch", PATH, async (_, index) => {
			if (index === 0)
				return refuse(409, "version_conflict", {
					message: "m",
					details: {
						current: subscriptionAnswer("netflix", { version: 9 }),
					},
				});
			await held;
			return ok(SAVED);
		});
		const { submit, result, onClose } = setup();
		await submit();
		act(() => result.current.conflictView?.onKeepMine());
		await vi.waitFor(() =>
			expect(result.current.conflictView?.isPending).toBe(true),
		);
		answer();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(patches[1]?.headers.get("if-match")).toBe('"9"');
	});
});
