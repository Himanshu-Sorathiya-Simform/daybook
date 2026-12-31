import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { GoalList, type GoalListProps } from "../GoalList";
import { draw } from "./draw";

const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const ended = (
	id: string,
	name: string,
	state: "completed" | "archived",
	progressMinor: number,
): GoalItem =>
	goalItem("vacation", {
		record: { id, name },
		item: {
			state,
			progressMinor,
			paceStatus: null,
			completedAt: "2026-10-20T06:00:00.000Z",
			completedMinor: 3000000,
			archivedAt: "2026-10-21T06:00:00.000Z",
		},
	});
const LAPTOP = ended("laptop", "Laptop", "completed", 100000);
const BIKE = ended("bike", "Bike", "archived", 0);
const PHONE = ended("phone", "Phone", "archived", 0);
const ALL = [VACATION, FUND, LAPTOP, BIKE, PHONE];
const CLOSED = { completed: false, archived: false };

function show(props: Partial<GoalListProps> = {}) {
	const on = {
		onOpenChange: vi.fn(),
		onSelect: vi.fn(),
		onAdd: vi.fn(),
		onStatusAction: vi.fn(),
	};
	const ui = (more: Partial<GoalListProps>) => (
		<GoalList
			items={ALL}
			formats={GOLDEN_FORMATS}
			view="list"
			open={CLOSED}
			selected={null}
			arrows="select"
			{...on}
			{...props}
			{...more}
		/>
	);
	const view = draw(ui({}));
	return {
		...view,
		...on,
		change: (more: Partial<GoalListProps>) => view.again(ui(more)),
	};
}
const active = () => screen.queryByRole("grid", { name: "Active" });
const group = (name: RegExp) => screen.queryByRole("button", { name });
const rowNames = (area: HTMLElement) =>
	within(area)
		.getAllByRole("row")
		.map((row) => row.getAttribute("aria-label")?.split(",")[0]);

describe("the groups (BR-F06-22)", () => {
	test("the active ones with what is left to go; the ended ones closed, with what is still in them", () => {
		const { container } = show();
		expect(container).toHaveTextContent("Active · 2 ₹1,15,000.00 to go");
		expect(rowNames(active()!)).toEqual(["Vacation", "Emergency fund"]);
		expect(group(/^Completed/)).toHaveAccessibleName(
			"Completed · 1 ₹1,000.00 still in it",
		);
		expect(group(/^Archived/)).toHaveAccessibleName("Archived · 2");
		expect(group(/^Completed/)).toHaveAttribute("aria-expanded", "false");
		expect(screen.queryByRole("grid", { name: "Archived" })).toBeNull();
	});

	test("an open group lists its Goals, and says how they are ordered", () => {
		show({ open: { completed: false, archived: true } });
		expect(group(/^Archived/)).toHaveAccessibleName("Archived · 2 Newest first");
		expect(rowNames(screen.getByRole("grid", { name: "Archived" }))).toEqual([
			"Bike",
			"Phone",
		]);
		expect(group(/^Completed/)).toHaveAttribute("aria-expanded", "false");
	});

	test("pressing a group's header opens or closes that one", async () => {
		const { user, onOpenChange } = show({
			open: { completed: true, archived: false },
		});
		await user.click(group(/^Archived/)!);
		expect(onOpenChange).toHaveBeenLastCalledWith("archived", true);
		await user.click(group(/^Completed/)!);
		expect(onOpenChange).toHaveBeenLastCalledWith("completed", false);
	});

	test("a group without Goals is not there, nor is either with none ended", () => {
		const { change } = show({ items: [VACATION, BIKE] });
		expect(group(/^Completed/)).toBeNull();
		expect(group(/^Archived/)).toBeVisible();
		change({ items: [VACATION] });
		expect(group(/^Archived/)).toBeNull();
	});

	test("nothing left to go is not said", () => {
		const { container } = show({
			items: [goalItem("vacation", { money: { progressMinor: 3000000 } })],
		});
		expect(container).toHaveTextContent("Active · 1");
		expect(container).not.toHaveTextContent("to go");
	});

	test("with no active Goal it says so, with New Goal", async () => {
		const { user, onAdd } = show({ items: [BIKE] });
		expect(active()).toBeNull();
		expect(screen.getByText("No active Goals.")).toBeVisible();
		expect(
			screen.getByText("Reopen one below, or start a new one."),
		).toBeVisible();
		await user.click(screen.getByRole("button", { name: "New Goal" }));
		expect(onAdd).toHaveBeenCalledOnce();
		expect(group(/^Archived/)).toBeVisible();
	});

	test("the Timeline draws the active ones alone", () => {
		show({ view: "timeline", open: { completed: true, archived: false } });
		expect(active()!.querySelector("[data-part=bar]")).toBeInTheDocument();
		expect(
			screen
				.getByRole("grid", { name: "Completed" })
				.querySelector("[data-part=bar]"),
		).toBeNull();
	});
});

describe("selecting (BR-F06-39)", () => {
	test.each(["list", "timeline"] as const)(
		"in the %s, pressing a Goal selects it, and again clears it",
		async (view) => {
			const { user, onSelect, change } = show({ view });
			await user.click(within(active()!).getByText("Vacation"));
			expect(onSelect).toHaveBeenLastCalledWith(VACATION.id);
			change({ selected: VACATION.id, view });
			const [first, second] = within(active()!).getAllByRole("row");
			expect(first).toHaveAttribute("aria-selected", "true");
			expect(second).toHaveAttribute("aria-selected", "false");
			await user.click(within(active()!).getByText("Vacation"));
			expect(onSelect).toHaveBeenLastCalledWith(null);
		},
	);

	test("an ended Goal is selected in its own group", async () => {
		const { user, onSelect, change } = show({
			open: { completed: false, archived: true },
		});
		await user.click(screen.getByText("Phone"));
		expect(onSelect).toHaveBeenCalledExactlyOnceWith("phone");
		change({ open: { completed: false, archived: true }, selected: "phone" });
		expect(screen.getByRole("row", { name: /^Phone/ })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});

	test("Down goes on from the last active Goal into an open group, never into a closed one", async () => {
		const { user, onSelect } = show({
			open: { completed: false, archived: true },
			selected: FUND.id,
		});
		await user.keyboard("{ArrowDown}");
		expect(onSelect).toHaveBeenLastCalledWith("bike");
		expect(screen.getByRole("row", { name: /^Bike/ })).toHaveFocus();
	});

	test("Up goes back, and with the arrows off neither does anything", async () => {
		const { user, onSelect, change } = show({ selected: FUND.id });
		await user.keyboard("{ArrowUp}");
		expect(onSelect).toHaveBeenCalledExactlyOnceWith(VACATION.id);
		onSelect.mockClear();
		change({ selected: null, arrows: "off" });
		(document.activeElement as HTMLElement).blur();
		await user.keyboard("{ArrowDown}");
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("where the panel is a drawer the arrows only move the focus", async () => {
		const { user, onSelect } = show({ arrows: "focus" });
		await user.keyboard("{ArrowDown}");
		expect(onSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("row", { name: /^Vacation/ })).toHaveFocus();
	});

	test.each([{ view: "list" }, { view: "timeline" }] as const)(
		"letters are the page's, never a search in the rows: $view",
		async ({ view }) => {
			const { user } = show({ view });
			await user.keyboard("{ArrowDown}");
			await user.keyboard("e");
			expect(screen.getByRole("row", { name: /^Vacation/ })).toHaveFocus();
		},
	);

	test("a status' button is about its Goal, in every group", async () => {
		const done = goalItem("vacation", { money: { progressMinor: 3000000 } });
		const { user, onStatusAction, onSelect } = show({ items: [FUND, done] });
		await user.click(screen.getByRole("button", { name: "Mark as completed" }));
		expect(onStatusAction).toHaveBeenCalledExactlyOnceWith(done, "complete");
		expect(onSelect).not.toHaveBeenCalled();
	});
});
