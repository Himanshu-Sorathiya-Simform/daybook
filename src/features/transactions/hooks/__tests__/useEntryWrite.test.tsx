import { act } from "@testing-library/react";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { ApiRequestError } from "@/lib/api/client";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import { row } from "../../lib/__tests__/fixtures";
import type { EntryLocale } from "../../lib/entry";
import { transactionKeys } from "../../lib/keys";
import { useEntryWrite } from "../useEntryWrite";
import { renderHookInApp } from "./helpers";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
	network.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => network.close());

const LOCALE: EntryLocale = {
	currency: "INR",
	numberLocale: "en-IN",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
};

const http = (
	status: number,
	code: string | null,
	fields: Record<string, string> = {},
) =>
	new ApiRequestError("http", {
		status,
		code,
		message: "",
		fields,
		details: {},
	});

function setup(
	editing: ReturnType<typeof row> | null = null,
	isShown: (field: string) => boolean = () => true,
) {
	const handlers = { onClose: vi.fn(), onFieldsRefused: vi.fn() };
	const view = renderHookInApp(() =>
		useEntryWrite({
			editing,
			locale: LOCALE,
			isShown,
			...handlers,
		}),
	);
	return { ...view, ...handlers };
}

describe("useEntryWrite (flows 7.1 and 7.3, BR-F03-24)", () => {
	test("starts with nothing to show", () => {
		const { result } = setup();
		expect(result.current.server).toEqual({});
		expect(result.current.failure).toBeNull();
		expect(result.current.conflict).toBeNull();
	});

	test("a 422 puts each message under its field, asks for focus, and the first unnamed one is the line", () => {
		const { result, onFieldsRefused } = setup();
		act(() =>
			result.current.refused(
				http(422, "validation_failed", {
					amountMinor: "Too big.",
					payee: "Too long.",
				}),
			),
		);
		expect(result.current.server).toEqual({
			amount: "Too big.",
			payee: "Too long.",
		});
		expect(onFieldsRefused).toHaveBeenCalledOnce();
	});

	test("a message for a field the dialog does not show is the line", () => {
		const { result } = setup(null, (field) => field !== "goal");
		act(() =>
			result.current.refused(
				http(422, "validation_failed", {
					goalId: "No Goal.",
					note: "Long.",
				}),
			),
		);
		expect(result.current.server).toEqual({ note: "Long." });
		expect(result.current.failure).toBe("No Goal.");
	});

	test("a failed request is one line", () => {
		const { result } = setup();
		act(() => result.current.refused(new ApiRequestError("network")));
		expect(result.current.failure).toBe("Your change wasn't saved. Try again.");
	});

	test("a 401 shows nothing, since the app answers it", () => {
		const { result } = setup();
		act(() => result.current.refused(http(401, "unauthenticated")));
		expect(result.current.failure).toBeNull();
		expect(result.current.server).toEqual({});
	});

	test("a create's 404 reads as a failed save", () => {
		const { result } = setup();
		act(() => result.current.refused(http(404, "not_found")));
		expect(result.current.failure).toBe("Your change wasn't saved. Try again.");
	});

	test("changing a field clears its message, and reset clears all of them", () => {
		const { result } = setup();
		act(() =>
			result.current.refused(
				http(422, "validation_failed", {
					amountMinor: "Too big.",
					payee: "Too long.",
				}),
			),
		);
		act(() => result.current.clear("amount"));
		expect(result.current.server).toEqual({ payee: "Too long." });
		act(() => result.current.reset());
		expect(result.current.server).toEqual({});
		expect(result.current.failure).toBeNull();
	});

	test("a conflict stays over the dialog until it is closed", () => {
		const { result, onClose } = setup(row());
		const current = row({ version: 2 });
		act(() =>
			result.current.setConflict({ current, change: { currency: "INR" } }),
		);
		expect(result.current.conflict?.current).toEqual(current);
		act(() => result.current.closeConflict());
		expect(result.current.conflict).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("Keep theirs closes the view and the dialog", () => {
		const { result, onClose } = setup(row());
		const current = row({ version: 2 });
		act(() =>
			result.current.setConflict({ current, change: { currency: "INR" } }),
		);
		act(() => result.current.keepTheirs(current));
		expect(result.current.conflict).toBeNull();
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("a non-API error is a bug and is thrown on", () => {
		const { result } = setup();
		expect(() => result.current.refused(new Error("bug"))).toThrow("bug");
	});
});

describe("what a refusal says and refreshes", () => {
	const conflict = () =>
		new ApiRequestError("http", {
			status: 422,
			code: "goal_archived",
			message: "Vacation is archived.",
			fields: {},
			details: {},
		});

	test("a refusal with its own words shows them", () => {
		const { result } = setup();
		act(() => result.current.refused(conflict()));
		expect(result.current.failure).toBe("Vacation is archived.");
	});

	test("reset clears the line too", () => {
		const { result } = setup();
		act(() => result.current.refused(conflict()));
		act(() => result.current.reset());
		expect(result.current.failure).toBeNull();
	});

	test("clearing a field with no message changes nothing", () => {
		const { result } = setup();
		const before = result.current.server;
		act(() => result.current.clear("payee"));
		expect(result.current.server).toBe(before);
	});

	test("an edit's 404 is not said in another tense: it reads as a failed save", () => {
		const { result } = setup(row());
		act(() => result.current.refused(http(404, "not_found")));
		expect(result.current.failure).toBe("Your change wasn't saved. Try again.");
	});

	test.each([
		["in the same year", "2026-11-02T06:30:00Z", "6 Oct to 16 Oct"],
		["in a later year", "2027-01-01T06:30:00Z", "6 Oct 2026 to 16 Oct 2026"],
	])(
		"a date refused on an edit names the row's own window, %s; on a create it keeps the server's words",
		(_, now, days) => {
			vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
			const refusal = () =>
				new ApiRequestError("http", {
					status: 422,
					code: "date_out_of_window",
					message: "",
					fields: { occurredOn: "Server words." },
					details: { firstOn: "2026-10-06", lastOn: "2026-10-16" },
				});
			const edit = setup(row());
			act(() => edit.result.current.refused(refusal()));
			expect(edit.result.current.server.date).toBe(
				`Choose a date from ${days}.`,
			);
			const create = setup();
			act(() => create.result.current.refused(refusal()));
			expect(create.result.current.server.date).toBe("Server words.");
		},
	);

	test("Keep theirs puts the saved row in every list, a charge's Subscription included", async () => {
		const { result, queryClient } = setup(row());
		const current = row({ version: 2, source: "subscription" });
		const names = [QUERY_ROOTS.subscriptions, "list"];
		queryClient.setQueryData(names, { seeded: true });
		queryClient.setQueryData(transactionKeys.facets({}), { seeded: true });
		await act(async () => result.current.keepTheirs(current));
		expect(queryClient.getQueryData(transactionKeys.detail(current.id))).toEqual(
			current,
		);
		expect(
			queryClient.getQueryState(transactionKeys.facets({}))?.isInvalidated,
		).toBe(true);
		expect(queryClient.getQueryState(names)?.isInvalidated).toBe(true);
	});

	test("a refusal about a Goal reads the Goals again", async () => {
		const { result, queryClient } = setup();
		const goals = [QUERY_ROOTS.goals, "list"];
		queryClient.setQueryData(goals, { seeded: true });
		await act(async () => result.current.refused(http(422, "goal_read_only")));
		expect(queryClient.getQueryState(goals)?.isInvalidated).toBe(true);
	});
});
