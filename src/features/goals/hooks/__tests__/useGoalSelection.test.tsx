import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";

import { goalItem } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { useGoalSelection } from "../useGoalSelection";

const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const setup = (items: GoalItem[] | undefined) =>
	renderHook((now: GoalItem[] | undefined) => useGoalSelection(now), {
		initialProps: items,
	});

test("nothing is selected until a Goal is chosen, and none can be chosen again", () => {
	const { result } = setup([VACATION, FUND]);
	expect(result.current.selected).toBeNull();
	act(() => result.current.choose(FUND.id));
	expect(result.current.selected).toBe(FUND.id);
	act(() => result.current.choose(null));
	expect(result.current.selected).toBeNull();
});

test("one gone from the list is not selected, and stays so when it comes back", () => {
	const { result, rerender } = setup([VACATION, FUND]);
	act(() => result.current.choose(FUND.id));
	rerender([VACATION]);
	expect(result.current.selected).toBeNull();
	rerender([VACATION, FUND]);
	expect(result.current.selected).toBeNull();
});

test("one still in a newer list stays selected", () => {
	const { result, rerender } = setup([VACATION, FUND]);
	act(() => result.current.choose(FUND.id));
	rerender([{ ...FUND, name: "Rainy day" }]);
	expect(result.current.selected).toBe(FUND.id);
});

test("while the list is not known the choice waits for it", () => {
	const { result, rerender } = setup(undefined);
	act(() => result.current.choose(FUND.id));
	expect(result.current.selected).toBe(FUND.id);
	rerender([FUND]);
	expect(result.current.selected).toBe(FUND.id);
});
