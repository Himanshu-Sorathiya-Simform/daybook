import { screen, within } from "@testing-library/react";
import { GridList as AriaGridList } from "react-aria-components";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { GoalRow } from "../GoalRow";
import { draw, markOf } from "./draw";

function show(goal: GoalItem) {
	const onStatusAction = vi.fn();
	const onSelect = vi.fn();
	const view = draw(
		<AriaGridList
			aria-label="Goals"
			selectionMode="single"
			onSelectionChange={onSelect}
		>
			<GoalRow
				goal={goal}
				formats={GOLDEN_FORMATS}
				onStatusAction={onStatusAction}
			/>
		</AriaGridList>,
	);
	return { ...view, onStatusAction, onSelect, row: screen.getByRole("row") };
}
const nameOf = (row: HTMLElement) => row.getAttribute("aria-label");
const reached = (item: Partial<GoalItem> = {}) =>
	goalItem("vacation", { money: { progressMinor: 3000000 }, item });
const ended = (state: "completed" | "archived", item: Partial<GoalItem> = {}) =>
	goalItem("vacation", {
		item: {
			state,
			paceStatus: null,
			completedAt: "2026-10-20T06:00:00.000Z",
			completedMinor: 3000000,
			archivedAt: "2026-10-21T06:00:00.000Z",
			...item,
		},
	});

describe("an active Goal (BR-F06-22)", () => {
	test("its icon, name, amounts, bar, percent with the date, need and status", () => {
		const { row } = show(goalItem("vacation"));
		expect(markOf(row, "size-10")?.style.color).toBe("var(--goal-teal)");
		expect(screen.getByText("₹5,000.00")).toHaveClass("font-semibold");
		expect(screen.getByText("Vacation")).toHaveClass("wrap-anywhere");
		expect(row).toHaveTextContent("₹5,000.00 of ₹30,000.00");
		expect(row).toHaveTextContent("16.7% · by 31 Mar 2027");
		expect(row).toHaveTextContent("₹6,250.00 a month");
		expect(row).toHaveTextContent("Behind. At your pace, about Sept 2027");
		expect(screen.getByText("Behind.").tagName).toBe("STRONG");
		const fill = row.querySelector<HTMLElement>("[data-part=fill]");
		expect(fill?.style.width).toBe("16.7%");
		expect(screen.queryByText("Locked")).toBeNull();
		expect(within(row).queryByRole("button")).toBeNull();
	});

	test("its name for a screen reader is the whole row, the Goal's name first", () => {
		const { row } = show(goalItem("vacation"));
		expect(nameOf(row)).toMatch(
			/^Vacation, ₹5,000\.00 of ₹30,000\.00, 16\.7% · by 31 Mar 2027, .*₹6,250\.00 a month.*, Behind\. At your pace, about Sept 2027/,
		);
	});

	test("without a date it has no need, and a status with no strong start", () => {
		const { row } = show(goalItem("emergencyFund"));
		expect(row).toHaveTextContent("10.0% · no date");
		expect(row).not.toHaveTextContent("a month");
		expect(row.querySelector("strong")).toBeNull();
		expect(nameOf(row)).toMatch(/10\.0% · no date, At your pace/);
	});

	test("one that reached its target offers Mark as completed, a small second button", async () => {
		const { user, row, onStatusAction, onSelect } = show(reached());
		expect(row).toHaveTextContent("Target reached.");
		const button = within(row).getByRole("button", {
			name: "Mark as completed",
		});
		expect(button).toHaveClass("h-8", "border-line-strong");
		await user.click(button);
		expect(onStatusAction).toHaveBeenCalledExactlyOnceWith("complete");
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("one whose date passed offers a new one", async () => {
		const { user, onStatusAction } = show(
			goalItem("vacation", { record: { targetDate: "2026-10-31" } }),
		);
		await user.click(screen.getByRole("button", { name: "Choose a new date" }));
		expect(onStatusAction).toHaveBeenCalledExactlyOnceWith("newDate");
	});

	test("a locked one has the badge, with its icon", () => {
		show(goalItem("vacation", { item: { locked: true } }));
		const badge = screen.getByText("Locked").closest(".border-line-strong");
		expect(badge?.querySelector("svg")).toBeInTheDocument();
		expect(screen.getByText("Locked.")).toBeVisible();
	});

	test("the bar has the Goal's own color", () => {
		const { row } = show(goalItem("vacation"));
		const colors = [
			...row.querySelectorAll<HTMLElement>("[data-part=fill]"),
		].map((part) => part.getAttribute("style"));
		expect(colors[0]).toContain("teal");
	});
});

describe("an ended Goal", () => {
	test("completed: what it reached, and what is still in it; no bar and no status", () => {
		const { row } = show(ended("completed"));
		expect(row).toHaveTextContent("Reached ₹30,000.00");
		expect(row).toHaveTextContent(
			"Completed 20 Oct 2026 · ₹5,000.00 still in it",
		);
		expect(row.querySelector("[data-part=fill]")).toBeNull();
		expect(row).not.toHaveTextContent("16.7%");
		expect(nameOf(row)).toBe(
			"Vacation, Reached ₹30,000.00, Completed 20 Oct 2026 · ₹5,000.00 still in it",
		);
	});

	test("archived: what was in it of its target", () => {
		const { row } = show(ended("archived", { progressMinor: 0 }));
		expect(nameOf(row)).toBe(
			"Vacation, ₹0.00 of ₹30,000.00, Archived 21 Oct 2026 · Nothing left in it",
		);
		expect(row).toHaveTextContent("Archived 21 Oct 2026 · Nothing left in it");
	});
});

test("pressing the row selects the Goal", async () => {
	const goal = goalItem("vacation");
	const { user, onSelect } = show(goal);
	await user.click(screen.getByText("Vacation"));
	expect([...(onSelect.mock.calls[0]?.[0] as Set<string>)]).toEqual([goal.id]);
});
