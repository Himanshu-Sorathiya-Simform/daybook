import { describe, expect, test } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import {
	destinationBody,
	destinationMessages,
	destinationOptions,
	type DestinationValues,
	kindOf,
	movedPercents,
	otherGoals,
	startDestination,
	targetOf,
} from "../destination";

const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const CAR = goalItem("vacation", { record: { id: "car", name: "Car" } });
const values = (over: Partial<DestinationValues> = {}): DestinationValues => ({
	to: "unallocated",
	payee: "",
	category: null,
	toGoalId: null,
	...over,
});

describe("the Goals it can move to", () => {
	test("every other active, unlocked one, in the page's order", () => {
		const items = [
			CAR,
			VACATION,
			goalItem("vacation", { record: { id: "l" }, item: { locked: true } }),
			goalItem("vacation", { record: { id: "c", state: "completed" } }),
			goalItem("vacation", { record: { id: "a", state: "archived" } }),
			FUND,
		];
		expect(otherGoals(items, VACATION.id)).toEqual([CAR, FUND]);
		expect(otherGoals([VACATION], VACATION.id)).toEqual([]);
	});

	test("one over its target still takes it", () => {
		const reached = goalItem("vacation", {
			record: { id: "r" },
			money: { progressMinor: 9000000 },
		});
		expect(otherGoals([reached], VACATION.id)).toEqual([reached]);
	});
});

describe("the start and the choice that holds", () => {
	test("back to unallocated, with the first other Goal in wait", () => {
		expect(startDestination([CAR, FUND])).toEqual(values({ toGoalId: "car" }));
		expect(startDestination([])).toEqual(values());
	});

	test("a move with nowhere to go falls back to unallocated", () => {
		expect(kindOf({ to: "goal" }, [])).toBe("unallocated");
		expect(kindOf({ to: "goal" }, [FUND])).toBe("goal");
		expect(kindOf({ to: "expense" }, [])).toBe("expense");
	});

	test("the Goal chosen, or the only one there is", () => {
		expect(targetOf({ toGoalId: FUND.id }, [CAR, FUND])).toBe(FUND);
		expect(targetOf({ toGoalId: "gone" }, [CAR, FUND])).toBeNull();
		expect(targetOf({ toGoalId: "gone" }, [FUND])).toBe(FUND);
		expect(targetOf({ toGoalId: FUND.id }, [])).toBeNull();
	});
});

describe("the choices (BR-F06-25)", () => {
	const labels = (others: Parameters<typeof destinationOptions>[0]) =>
		destinationOptions(others).map(({ value, label }) => [value, label]);

	test("each with what it means", () => {
		expect(destinationOptions([CAR, FUND])).toEqual([
			{
				value: "unallocated",
				label: "Back to my unallocated savings",
				description:
					"It stays yours to spend or save. It isn't counted as spending.",
			},
			{
				value: "expense",
				label: "I spent it",
				description: "Also adds the expense, so you enter it once.",
			},
			{
				value: "goal",
				label: "To another Goal",
				description: "Moves it in one step.",
			},
		]);
	});

	test("one other Goal is named, and with none the choice is left out", () => {
		expect(labels([FUND])[2]).toEqual(["goal", "To Emergency fund"]);
		expect(labels([])).toHaveLength(2);
	});
});

describe("the messages and what is sent", () => {
	const ID = "0192f0c4-7a1e-7c3b-9d2a-000000000002";

	test("unallocated needs nothing, whatever the other boxes hold", () => {
		const back = values({ payee: "a".repeat(200) });
		expect(destinationMessages(back, [FUND])).toEqual({});
		expect(destinationBody(back, [FUND], ID)).toEqual({ kind: "unallocated" });
	});

	test("an expense needs who was paid and a category", () => {
		const spent = values({ to: "expense" });
		expect(destinationMessages(spent, [])).toEqual({
			payee: "Enter who you paid, or who paid you.",
			category: "Choose a category.",
		});
		expect(destinationMessages({ ...spent, payee: "  " }, [])).toHaveProperty(
			"payee",
		);
		expect(destinationBody({ ...spent, payee: "IndiGo" }, [], ID)).toBeNull();
	});

	test("boxes that are fine have no message at all, not an empty one", () => {
		const spent = values({ to: "expense", payee: "IndiGo", category: "travel" });
		expect(destinationMessages(spent, [])).toStrictEqual({});
	});

	test("a payee of 80 characters is fine, and 81 is not", () => {
		const spent = (length: number) =>
			destinationMessages(
				values({
					to: "expense",
					payee: "a".repeat(length),
					category: "travel",
				}),
				[],
			);
		expect(spent(80)).toEqual({});
		expect(spent(81)).toEqual({ payee: "Use 80 characters or fewer." });
	});

	test("an expense is sent with its own id", () => {
		expect(
			destinationBody(
				values({ to: "expense", payee: "IndiGo", category: "travel" }),
				[],
				ID,
			),
		).toEqual({ kind: "expense", id: ID, payee: "IndiGo", category: "travel" });
	});

	test("a move is sent with the Goal", () => {
		const move = values({ to: "goal", toGoalId: FUND.id });
		expect(destinationMessages(move, [CAR, FUND])).toEqual({});
		expect(destinationBody(move, [CAR, FUND], ID)).toEqual({
			kind: "goal",
			id: ID,
			goalId: FUND.id,
		});
	});

	test("a chosen Goal that can no longer take it has to be chosen again", () => {
		const move = values({ to: "goal", toGoalId: "gone" });
		expect(destinationMessages(move, [CAR, FUND])).toEqual({
			toGoalId: "Choose a Goal.",
		});
		expect(destinationBody(move, [CAR, FUND], ID)).toBeNull();
	});

	test("a move with no Goal left goes back to unallocated", () => {
		const move = values({ to: "goal", toGoalId: "gone" });
		expect(destinationMessages(move, [])).toEqual({});
		expect(destinationBody(move, [], ID)).toEqual({ kind: "unallocated" });
	});
});

test("golden: 2,000.00 takes Emergency fund from 10.0% to 12.0%", () => {
	expect(movedPercents(FUND, 200000, GOLDEN_FORMATS)).toEqual({
		before: "10.0%",
		after: "12.0%",
	});
});

test("money that is kept sends no destination", () => {
	expect(
		destinationBody(
			{ to: "keep", payee: "IndiGo", category: "food", toGoalId: null },
			[],
			"id",
		),
	).toBeNull();
});
