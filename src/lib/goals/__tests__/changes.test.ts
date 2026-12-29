// @vitest-environment node
import { describe, expect, test } from "vitest";

import { endedAt, goalAccepts, stateRefusal, writeRefusal } from "../changes";
import type { GoalState } from "../model";

const LOCKED =
	"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.";

describe("what a Goal accepts (BR-F06-11)", () => {
	const none = {
		contribution: false,
		withdrawal: false,
		rowChange: false,
		edit: false,
		complete: false,
		archive: false,
		reopen: false,
	};
	test.each([
		[
			"active",
			false,
			{
				contribution: true,
				withdrawal: true,
				rowChange: true,
				edit: true,
				complete: true,
				archive: true,
				reopen: false,
			},
		],
		["active", true, { ...none, archive: true }],
		["completed", false, { ...none, withdrawal: true, reopen: true }],
		["archived", false, { ...none, withdrawal: true, reopen: true }],
	] as const)("%s, locked %s", (state, locked, expected) => {
		expect(goalAccepts({ state, locked })).toEqual(expected);
	});
});

describe("why a write is refused", () => {
	const refused = (
		state: GoalState,
		locked: boolean,
		write: Parameters<typeof writeRefusal>[1],
	) => writeRefusal({ name: "Vacation", state, locked }, write, 3);

	test("an active Goal takes every write", () => {
		for (const write of [
			"contribution",
			"withdrawal",
			"rowChange",
			"edit",
		] as const)
			expect(refused("active", false, write)).toBeNull();
	});

	test("a locked Goal takes none, with one message", () => {
		for (const write of [
			"contribution",
			"withdrawal",
			"rowChange",
			"edit",
		] as const)
			expect(refused("active", true, write)).toBe(LOCKED);
	});

	test.each(["completed", "archived"] as const)(
		"a %s Goal takes a withdrawal alone",
		(state) => {
			expect(refused(state, false, "withdrawal")).toBeNull();
			expect(refused(state, false, "contribution")).toBe(
				`Vacation is ${state}. Reopen it to add money.`,
			);
			expect(refused(state, false, "rowChange")).toBe(
				`Vacation is ${state}, so its Transactions can't be changed.`,
			);
			expect(refused(state, false, "edit")).toBe(
				"Reopen Vacation to change it.",
			);
		},
	);
});

describe("why a state change is refused (BR-F06-07 to BR-F06-10, AC-F06-13)", () => {
	const change = (
		from: GoalState,
		to: GoalState,
		{ locked = false, progressMinor = 100 } = {},
	) =>
		stateRefusal(
			{
				name: "Vacation",
				state: from,
				locked,
				targetMinor: 100,
				progressMinor,
			},
			to,
			3,
		);

	test.each([
		["active", "completed"],
		["active", "archived"],
		["completed", "active"],
		["archived", "active"],
	] as const)("%s to %s is allowed", (from, to) => {
		expect(change(from, to)).toBeNull();
	});

	test.each([
		["active", "active", "Vacation is already active."],
		["completed", "completed", "Vacation is already completed."],
		["archived", "archived", "Vacation is already archived."],
		["completed", "archived", "Reopen Vacation first."],
		["archived", "completed", "Reopen Vacation first."],
	] as const)("%s to %s is refused", (from, to, message) => {
		expect(change(from, to)).toEqual({ code: "validation_failed", message });
	});

	test("Complete needs the target, exactly or more", () => {
		expect(change("active", "completed", { progressMinor: 100 })).toBeNull();
		expect(change("active", "completed", { progressMinor: 101 })).toBeNull();
		expect(change("active", "completed", { progressMinor: 99 })).toEqual({
			code: "goal_not_reached",
			message: "Vacation is below its target again.",
		});
	});

	test("a locked Goal can be archived, not completed, and the lock is named before the target", () => {
		const locked = { locked: true, progressMinor: 0 };
		expect(change("active", "archived", locked)).toBeNull();
		expect(change("active", "completed", locked)).toEqual({
			code: "goal_read_only",
			message: LOCKED,
		});
	});

	test("the wrong state is named before the lock and the target", () => {
		expect(
			change("archived", "completed", { locked: true, progressMinor: 0 })
				?.code,
		).toBe("validation_failed");
	});

	test("Archive and Reopen don't look at the target", () => {
		expect(change("active", "archived", { progressMinor: 0 })).toBeNull();
		expect(change("completed", "active", { progressMinor: 0 })).toBeNull();
	});
});

describe("when a Goal ended (BR-F06-10)", () => {
	const createdAt = "2026-09-01T06:30:00.000Z";
	const now = new Date("2026-11-02T06:30:00.000Z");
	test.each([
		["a queued change keeps its own time", "2026-10-20T10:00:00.000Z", null],
		["now itself", "2026-11-02T06:30:00.000Z", null],
		["a clock ahead", "2026-11-02T06:34:00.000Z", now.toISOString()],
		["before the Goal was created", "2026-08-01T00:00:00.000Z", createdAt],
		["the creation itself", createdAt, null],
	])("%s", (_label, changedAt, expected) => {
		expect(endedAt(changedAt, { createdAt, now })).toBe(expected ?? changedAt);
	});

	test("is written with milliseconds, however it was sent", () => {
		expect(endedAt("2026-10-20T10:00:00Z", { createdAt, now })).toBe(
			"2026-10-20T10:00:00.000Z",
		);
	});

	// The table refuses an end before the creation, so the creation has to win.
	test("a Goal created by a fast clock ends when it was created, though that is ahead", () => {
		const ahead = "2026-11-02T06:33:00.000Z";
		expect(endedAt(now.toISOString(), { createdAt: ahead, now })).toBe(ahead);
	});
});
