import { act, renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import type { TxnType } from "@/lib/transactions/model";
import { GOLDEN_PAYEES } from "@/lib/transactions/__tests__/payee-fixtures";
import { usePayeeCategory } from "../usePayeeCategory";

const [SWIGGY] = GOLDEN_PAYEES;
if (!SWIGGY) throw new Error("The golden payees are empty.");

function setup(type: TxnType = "expense") {
	const setPayee = vi.fn();
	const setCategory = vi.fn();
	const view = renderHook(() =>
		usePayeeCategory({ typeNow: () => type, setPayee, setCategory }),
	);
	return { ...view, setPayee, setCategory };
}

describe("usePayeeCategory (BR-F03-45, D-89)", () => {
	const food = { ...SWIGGY, payee: "Swiggy", lastCategory: "food" as const };

	test("a payee fills itself and its last category, and the hint says so", () => {
		const { result, setPayee, setCategory } = setup();
		expect(result.current.hint).toBeUndefined();
		expect(result.current.expanded).toBe(false);
		act(() => result.current.choosePayee(food));
		expect(setPayee).toHaveBeenCalledExactlyOnceWith("Swiggy");
		expect(setCategory).toHaveBeenCalledExactlyOnceWith("food");
		expect(result.current.hint).toBe("From your last Swiggy Transaction");
	});

	test("a last category of another type is left out, with no hint", () => {
		const { result, setPayee, setCategory } = setup();
		act(() => result.current.choosePayee({ ...food, lastCategory: "salary" }));
		expect(setPayee).toHaveBeenCalledOnce();
		expect(setCategory).not.toHaveBeenCalled();
		expect(result.current.hint).toBeUndefined();
	});

	test("the hint goes once the category is chosen by hand, and the tiles stay open", () => {
		const { result } = setup();
		act(() => {
			result.current.choosePayee(food);
			result.current.setExpanded(true);
		});
		act(() => result.current.forget());
		expect(result.current.hint).toBeUndefined();
		expect(result.current.expanded).toBe(true);
	});

	test("reset closes the tiles too", () => {
		const { result } = setup();
		act(() => {
			result.current.choosePayee(food);
			result.current.setExpanded(true);
		});
		act(() => result.current.reset());
		expect(result.current.hint).toBeUndefined();
		expect(result.current.expanded).toBe(false);
	});
});
