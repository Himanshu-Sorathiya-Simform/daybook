import { describe, expect, test } from "vitest";

import { type ApiErrorKind, ApiRequestError } from "@/lib/api/client";
import { goalItem } from "@/lib/goals/__tests__/fixtures";
import {
	EarlierTryError,
	readGoalUndoError,
	readGoalWriteError,
	readStateError,
	RefusedError,
} from "../write-errors";

const CURRENT = goalItem("vacation", { record: { version: 9 } });
const FAILED =
	"The Goal could not be saved. Check your connection and try again. Your changes are still here.";
const UNDO_FAILED =
	"The Goal could not be saved. Check your connection and try again.";

/** A refusal as the client throws it. */
const refusal = (
	status: number,
	code: string,
	{
		message = "The server's words.",
		fields = {},
		details = {},
	}: {
		message?: string;
		fields?: Record<string, string>;
		details?: Record<string, unknown>;
	} = {},
) =>
	new ApiRequestError("http", {
		status,
		code,
		message,
		fields,
		details,
	});
/** No answer, or one without a status. */
const unanswered = (kind: ApiErrorKind) => new ApiRequestError(kind);

describe("a refused write from a dialog (F06 sections 7 and 8)", () => {
	test.each(["network", "timeout", "http"] as const)(
		"no answer it can use, %s: the values are still there",
		(kind) => {
			expect(readGoalWriteError(unanswered(kind))).toEqual({
				kind: "line",
				message: FAILED,
				isStale: false,
			});
		},
	);

	test.each([500, 502, 503])("a %i is the same line", (status) => {
		expect(readGoalWriteError(refusal(status, "internal"))).toEqual({
			kind: "line",
			message: FAILED,
			isStale: false,
		});
	});

	test("an earlier press that got through says so, and that the values are still there", () => {
		expect(readGoalWriteError(new EarlierTryError())).toEqual({
			kind: "repeat",
			message:
				"Your earlier try was saved. Check the amounts, and save again only if you want this as well.",
		});
		expect(readGoalWriteError(refusal(409, "id_conflict"))).toEqual({
			kind: "repeat",
			message: "The server's words.",
		});
	});

	test("a Goal that ended meanwhile is said in the server's words, and the page is behind", () => {
		expect(readGoalWriteError(refusal(422, "goal_read_only"))).toEqual({
			kind: "line",
			message: "The server's words.",
			isStale: true,
		});
	});

	test("the Goal it moves to is gone", () => {
		expect(
			readGoalWriteError(
				refusal(422, "parent_missing", { fields: { goalId: "x" } }),
			),
		).toEqual({
			kind: "gone",
			message: "This Goal was deleted on another device.",
		});
	});

	test("messages under fields keep the server's paths", () => {
		const fields = { targetDate: "Choose a date after today." };
		expect(
			readGoalWriteError(refusal(422, "validation_failed", { fields })),
		).toEqual({ kind: "fields", fields });
	});

	test.each([
		[422, "currency_mismatch"],
		[429, "rate_limited"],
	])("a %i %s is the server's own words", (status, code) => {
		expect(readGoalWriteError(refusal(status, code))).toEqual({
			kind: "line",
			message: "The server's words.",
			isStale: status === 422,
		});
	});

	test("a 404 says it was deleted on another device", () => {
		expect(readGoalWriteError(refusal(404, "not_found"))).toEqual({
			kind: "gone",
			message: "This Goal was deleted on another device.",
		});
	});

	test("a 401 and a missing profile are the app's to answer", () => {
		expect(readGoalWriteError(refusal(401, "unauthenticated"))).toEqual({
			kind: "handled",
		});
		expect(readGoalWriteError(refusal(403, "profile_required"))).toEqual({
			kind: "handled",
		});
	});

	test("a 409 with the Goal as it is now is a conflict", () => {
		expect(
			readGoalWriteError(
				refusal(409, "version_conflict", { details: { current: CURRENT } }),
			),
		).toEqual({ kind: "conflict", current: CURRENT });
	});

	test.each([
		["none", undefined],
		["null", null],
		["a word", "vacation"],
		["no id", { ...CURRENT, id: undefined }],
		["a version as text", { ...CURRENT, version: "9" }],
		["no name", { ...CURRENT, name: undefined }],
		["no target", { ...CURRENT, targetMinor: undefined }],
		["no state", { ...CURRENT, state: undefined }],
	])("a 409 with %s of a Goal is a line, not a broken view", (_name, current) => {
		expect(
			readGoalWriteError(
				refusal(409, "version_conflict", { details: { current } }),
			),
		).toEqual({
			kind: "line",
			message: "The server's words.",
			isStale: false,
		});
	});

	test("another 409 with a Goal in it is no conflict", () => {
		expect(
			readGoalWriteError(
				refusal(409, "id_conflict", { details: { current: CURRENT } }),
			).kind,
		).toBe("repeat");
	});

	test("a bug is thrown on, not shown as a lost connection", () => {
		const bug = new TypeError("x is not a function");
		expect(() => readGoalWriteError(bug)).toThrow(bug);
		expect(() => readGoalUndoError(bug)).toThrow(bug);
	});
});

describe("a refused Undo (BR-F06-31)", () => {
	const failed = (message: string, isStale: boolean) => ({
		kind: "failed",
		message,
		isStale,
	});

	test.each(["network", "timeout", "http"] as const)("%s", (kind) => {
		expect(readGoalUndoError(unanswered(kind))).toEqual(
			failed(UNDO_FAILED, false),
		);
	});

	test("a 5xx", () => {
		expect(readGoalUndoError(refusal(500, "internal"))).toEqual(
			failed(UNDO_FAILED, false),
		);
	});

	test("a 404: the page is out of date", () => {
		expect(readGoalUndoError(refusal(404, "not_found"))).toEqual(
			failed("This Goal was deleted on another device.", true),
		);
	});

	test.each([{}, { goal: "Send the earlier values." }])(
		"any 422, with fields %j",
		(fields) => {
			expect(
				readGoalUndoError(refusal(422, "validation_failed", { fields })),
			).toEqual(failed("This change can't be undone any more.", true));
		},
	);

	test("a 409 with a Goal is a conflict, and without one says it changed", () => {
		expect(
			readGoalUndoError(
				refusal(409, "version_conflict", { details: { current: CURRENT } }),
			),
		).toEqual({ kind: "conflict", current: CURRENT });
		expect(readGoalUndoError(refusal(409, "version_conflict"))).toEqual(
			failed(
				"This was changed on another device, so it can't be undone.",
				true,
			),
		);
	});

	test("a Goal with other Transactions now: the server's words, read again", () => {
		expect(readGoalUndoError(refusal(409, "has_dependents"))).toEqual(
			failed("The server's words.", true),
		);
	});

	test("a 429 is the server's words, with nothing out of date", () => {
		expect(readGoalUndoError(refusal(429, "rate_limited"))).toEqual(
			failed("The server's words.", false),
		);
	});

	test("a 401 is the app's to answer", () => {
		expect(readGoalUndoError(refusal(401, "unauthenticated"))).toEqual({
			kind: "handled",
		});
	});
});

describe("the refusals of Complete, Archive, Reopen and Delete", () => {
	test("a 403 at the limit asks for room, with the server's words", () => {
		expect(readGoalWriteError(refusal(403, "premium_required"))).toEqual({
			kind: "limit",
			message: "The server's words.",
		});
	});

	test("another number of Transactions: its words, and the page is behind", () => {
		expect(
			readGoalWriteError(
				refusal(409, "has_dependents", { details: { count: 4 } }),
			),
		).toEqual({
			kind: "line",
			message: "The server's words.",
			isStale: true,
		});
	});

	test("without an answer, the words the dialog gives", () => {
		const read = (error: unknown) => readGoalWriteError(error, "Not deleted.");
		expect(read(unanswered("network"))).toMatchObject({
			message: "Not deleted.",
			isStale: false,
		});
		expect(read(refusal(500, "internal"))).toMatchObject({
			message: "Not deleted.",
		});
		expect(read(refusal(422, "goal_not_reached"))).toMatchObject({
			message: "The server's words.",
		});
	});

	test("a change that can't be made any more is a line, and the page is behind", () => {
		expect(readGoalWriteError(new RefusedError("Not now."))).toEqual({
			kind: "line",
			message: "Not now.",
			isStale: true,
		});
	});
});

describe("a 409 on a state change (BR-F06-29)", () => {
	const GOAL = goalItem("vacation");
	const AT = "2026-11-02T06:30:42.500Z";
	const money = {
		kind: "take-out" as const,
		withdrawalId: "01930000-0000-7000-8000-000000000001",
		amountMinor: 500000,
		currency: "INR" as const,
		occurredAt: AT,
		occurredOn: "2026-11-02",
		createdAt: AT,
		to: { kind: "unallocated" as const },
	};
	const stale = (current: unknown) =>
		refusal(409, "version_conflict", { details: { current } });
	const read = (
		current: ReturnType<typeof goalItem>,
		state: "active" | "completed" | "archived",
		{ takes = false, goal = GOAL } = {},
	) => {
		const error = stale(current);
		try {
			return readStateError(error, {
				goal,
				body: { state, changedAt: AT, ...(takes ? { money } : {}) },
				limit: 3,
			});
		} catch (thrown) {
			return thrown === error ? "asks" : (thrown as Error);
		}
	};
	const archived = goalItem("vacation", {
		record: { state: "archived", archivedAt: AT, version: 8 },
	});
	const completed = goalItem("vacation", {
		record: { state: "completed", completedAt: AT, completedMinor: 3000000 },
	});

	test("still possible: thrown on, for the conflict view to ask", () => {
		const renamed = goalItem("vacation", { record: { name: "Japan" } });
		expect(read(renamed, "archived")).toBe("asks");
		expect(read(renamed, "archived", { takes: true })).toBe("asks");
		expect(read(archived, "active", { goal: archived })).toBe("asks");
	});

	test("already as asked, with the money still in it: done", () => {
		expect(read(archived, "archived")).toEqual(archived);
		expect(read(completed, "completed")).toEqual(completed);
		expect(read(GOAL, "active", { goal: archived })).toEqual(GOAL);
	});

	test("already as asked, but the money was to leave or has left: it says so", () => {
		const emptied = goalItem("vacation", {
			record: { state: "archived", archivedAt: AT },
			money: { progressMinor: 0 },
		});
		const ALREADY = new RefusedError("Vacation is already archived.");
		expect(read(archived, "archived", { takes: true })).toEqual(ALREADY);
		expect(read(emptied, "archived")).toEqual(ALREADY);
	});

	test.each([
		[archived, "completed", "Reopen Vacation first."],
		[completed, "archived", "Reopen Vacation first."],
		[GOAL, "completed", "Vacation is below its target again."],
		[
			goalItem("vacation", {
				money: { progressMinor: 3000000 },
				item: { locked: true },
			}),
			"completed",
			"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
		],
	] as const)("can't be made any more: why not", (current, state, message) => {
		expect(read(current, state)).toEqual(new RefusedError(message));
	});

	test("any other error, or a 409 without a Goal, is thrown on as it is", () => {
		const sent = {
			goal: GOAL,
			body: { state: "archived" as const, changedAt: AT },
			limit: 3,
		};
		for (const error of [
			new TypeError("a bug"),
			unanswered("network"),
			refusal(422, "validation_failed", { fields: { state: "No." } }),
			refusal(409, "id_conflict", { details: { current: archived } }),
			stale({}),
			stale(undefined),
		]) {
			let thrown: unknown;
			try {
				readStateError(error, sent);
			} catch (caught) {
				thrown = caught;
			}
			expect(thrown).toBe(error);
		}
	});
});
