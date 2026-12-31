import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalConflict } from "../../hooks/useGoalWrite";
import { ConflictDialog } from "../ConflictDialog";
import { draw, markOf } from "./draw";

const CURRENT = goalItem("vacation", {
	record: { name: "Goa trip", icon: "car", color: "orange" },
});
const LINE = "Keep mine saves your change to the Goal as it is saved now.";

function show(change: Partial<GoalConflict> = {}, isPending = false) {
	const on = { onKeepMine: vi.fn(), onKeepTheirs: vi.fn(), onClose: vi.fn() };
	const view = draw(
		<ConflictDialog
			conflict={{
				current: CURRENT,
				yours: goalItem("vacation"),
				line: LINE,
				isDelete: false,
				...on,
				...change,
			}}
			formats={GOLDEN_FORMATS}
			isPending={isPending}
		/>,
	);
	return { ...view, ...on };
}
const button = (name: string) => screen.getByRole("button", { name });

describe("ConflictDialog (BR-F06-29)", () => {
	test("the two versions side by side, in five rows, with what differs marked", () => {
		show();
		const dialog = screen.getByRole("dialog", {
			name: "This Goal changed on another device",
		});
		const rows = within(within(dialog).getByRole("table")).getAllByRole("row");
		const cells = rows.map((row) =>
			[...row.children].map((cell) => cell.textContent?.trim()),
		);
		expect(cells[0]).toEqual(["Field", "Yours", "Saved now"]);
		expect(cells.slice(1).map(([field]) => field)).toEqual([
			expect.stringMatching(/^Name/),
			"Target",
			"Reach it by",
			expect.stringMatching(/^Icon and color/),
			"State",
		]);
		expect(within(rows[1]!).getByText("Vacation")).toBeVisible();
		expect(within(rows[1]!).getByText("Goa trip")).toBeVisible();
		expect(within(rows[4]!).getByText("Plane, teal")).toBeVisible();
		expect(within(rows[4]!).getByText("Car, orange")).toBeVisible();
		expect(screen.getAllByText("Differs")).toHaveLength(2);
		expect(screen.getByText(LINE)).toBeVisible();
	});

	test("its amounts line up", () => {
		show();
		expect(
			screen.getAllByText("₹30,000.00")[0]!.closest(".figures"),
		).not.toBeNull();
	});

	test("the icons are drawn beside their words, small", () => {
		show();
		const row = screen.getByText("Plane, teal").closest("tr")!;
		expect(row.querySelectorAll(".size-7")).toHaveLength(2);
		expect(markOf(row, "size-7")?.style.color).toBe("var(--goal-teal)");
	});

	test("Keep mine, Keep theirs and closing are each the conflict's own", async () => {
		const { user, onKeepMine, onKeepTheirs, onClose } = show();
		await user.click(button("Keep mine"));
		expect(onKeepMine).toHaveBeenCalledOnce();
		await user.click(button("Keep theirs"));
		expect(onKeepTheirs).toHaveBeenCalledOnce();
		expect(onClose).not.toHaveBeenCalled();
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("an Undo that deletes asks for it in its own words", () => {
		show({ isDelete: true, line: null });
		expect(button("Delete anyway")).toBeVisible();
		expect(button("Keep it")).toBeVisible();
		expect(
			screen.getByText(/^It changed after you chose to undo it\./),
		).toBeVisible();
		expect(screen.queryByText(LINE)).toBeNull();
	});

	test("and a delete the user chose in its own", () => {
		show({ isDelete: true, line: null, deleteIntro: "You chose to delete it." });
		expect(screen.getByText("You chose to delete it.")).toBeVisible();
		expect(screen.queryByText(/chose to undo it/)).toBeNull();
	});

	test("while Keep mine is on its way it cannot be pressed again", async () => {
		const { user, onKeepMine } = show({}, true);
		await user.click(screen.getByRole("button", { name: /Keep mine/ }));
		expect(onKeepMine).not.toHaveBeenCalled();
	});
});
