import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalList } from "@/lib/goals/answers";
import { GoalsSummary } from "../GoalsSummary";
import { draw, GERMAN_NUMBERS } from "./draw";
import { listOf } from "./money";

function show(list: GoalList = listOf(), formats = GOLDEN_FORMATS) {
	const onShareOut = vi.fn();
	const view = draw(
		<GoalsSummary
			list={list}
			formats={formats}
			onShareOut={onShareOut}
		/>,
	);
	const part = (name: string) =>
		view.container.querySelector<HTMLElement>(`[data-part="${name}"]`);
	return { ...view, onShareOut, part };
}
const share = () => screen.queryByRole("button", { name: "Share it out" });

describe("GoalsSummary (BR-F06-22)", () => {
	// F06 section 5: 15,000.00 in Goals of 1,04,363.00 saved.
	test("golden: what is in Goals, what is left, and everything saved", () => {
		const { container } = show();
		const saved = screen.getByText("Saved in Goals").parentElement!;
		expect(within(saved).getByText("₹15,000.00")).toHaveClass("sr-only");
		expect(container).toHaveTextContent("Everything you've saved");
		expect(screen.getByText("₹1,04,363.00")).toBeVisible();
		expect(container).toHaveTextContent("In Goals ₹15,000.00");
		expect(container).toHaveTextContent("Unallocated ₹89,363.00");
		expect(
			screen.getByText(/to go · ₹7,000\.00 added in October, nothing yet/),
		).toBeVisible();
		expect(container).not.toHaveTextContent("More is set aside");
	});

	test("the bar is split where the figures are, and says nothing of its own", () => {
		const { part } = show();
		expect(part("goals")?.style.width).toBe(`${(1500000 / 10436300) * 100}%`);
		expect(part("unallocated")).toBeInTheDocument();
		expect(part("goals")?.parentElement).toHaveAttribute("aria-hidden", "true");
	});

	test("nothing saved is an empty track", () => {
		const { part } = show(
			listOf(undefined, {
				savedMinor: 0,
				unallocatedAllTimeMinor: 0,
				netSavingsAllTimeMinor: 0,
			}),
		);
		expect(part("goals")).toBeNull();
		expect(part("unallocated")).toBeNull();
	});

	test("one paisa in Goals and one beside it still draw their parts", () => {
		const { part, container } = show(
			listOf(undefined, {
				savedMinor: 1,
				unallocatedAllTimeMinor: 1,
				netSavingsAllTimeMinor: 1000000,
			}),
		);
		expect(part("goals")).toBeInTheDocument();
		expect(part("unallocated")).toBeInTheDocument();
		expect(container).not.toHaveTextContent("More is set aside");
	});

	test("everything in Goals fills the bar, with no word of too much", () => {
		const { part, container } = show(
			listOf(undefined, {
				unallocatedAllTimeMinor: 0,
				netSavingsAllTimeMinor: 1500000,
			}),
		);
		expect(part("goals")?.style.width).toBe("100%");
		expect(part("unallocated")).toBeNull();
		expect(container).not.toHaveTextContent("More is set aside");
	});

	test("more in Goals than was saved says so, and the figure is negative", () => {
		const { part } = show(
			listOf(undefined, {
				unallocatedAllTimeMinor: -1,
				netSavingsAllTimeMinor: 1499999,
			}),
		);
		expect(
			screen.getByText("More is set aside in Goals than you've saved."),
		).toBeVisible();
		expect(screen.getByText("−₹0.01")).toHaveClass("text-neg", "font-semibold");
		expect(part("unallocated")).toBeNull();
		expect(share()).toBeNull();
	});

	test("Share it out opens the dialog, as a second action", async () => {
		const { user, onShareOut } = show();
		expect(share()).toHaveClass("border-line-strong");
		await user.click(share()!);
		expect(onShareOut).toHaveBeenCalledOnce();
	});

	test("with no Goal that needs money it is not offered", () => {
		show(listOf([goalItem("vacation", { money: { progressMinor: 3000000 } })]));
		expect(share()).toBeNull();
	});

	test("the amounts follow the profile's numbers, and a sum below zero stays plain", () => {
		const { container } = show(
			listOf(undefined, { savedMinor: -500000 }),
			GERMAN_NUMBERS,
		);
		const saved = screen.getByText("Saved in Goals").parentElement!;
		expect(saved.querySelector(".sr-only")).toHaveTextContent("−5.000,00");
		expect(saved.querySelector(".text-neg")).toBeNull();
		expect(container).toHaveTextContent("89.363,00");
	});
});
