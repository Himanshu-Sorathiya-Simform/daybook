import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalSummary } from "@/lib/goals/answers";
import { LimitPopover } from "../LimitPopover";
import { FUND, listOf, VACATION } from "./money";

const REACHED = goalItem("vacation", {
	record: { id: "reached", name: "Scooter" },
	money: { progressMinor: 3000000 },
});

function show({
	items = [VACATION, FUND, REACHED],
	summary = {},
	reopen = null,
}: {
	items?: GoalItem[];
	summary?: Partial<GoalSummary>;
	reopen?: GoalItem | null;
} = {}) {
	const onEnd = vi.fn();
	const onClose = vi.fn();
	function Page() {
		const anchor = useRef<HTMLButtonElement>(null);
		return (
			<>
				<button ref={anchor}>New Goal</button>
				<LimitPopover
					anchor={anchor}
					list={listOf(items, { activeCount: 3, limit: 3, ...summary })}
					reopen={reopen}
					formats={GOLDEN_FORMATS}
					onEnd={onEnd}
					onClose={onClose}
				/>
			</>
		);
	}
	render(<Page />);
	return { onEnd, onClose, user: userEvent.setup() };
}
const rows = () =>
	within(screen.getByRole("dialog"))
		.getAllByRole("listitem")
		.map((row) => row.textContent);

describe("the limit popover (BR-F06-30, AC-F06-36)", () => {
	test("its title, its line, and each Goal with its way out", () => {
		show();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Free includes 3 active Goals",
		);
		expect(
			screen.getByText("Complete or archive one to make room:"),
		).toBeVisible();
		expect(rows()).toEqual([
			"Scooter Reached its targetComplete",
			"Emergency fund Last added 2 OctArchive",
			"Vacation Last added 15 OctArchive",
		]);
	});

	test("each Goal has its small mark in its color, and a quiet, small button", () => {
		show();
		const row = screen.getAllByRole("listitem")[2]!;
		expect(row.querySelector<HTMLElement>(".size-7")!.style.color).toBe(
			"var(--goal-teal)",
		);
		expect(within(row).getByRole("button")).toHaveClass(
			"h-8",
			"border-transparent",
			"text-accent",
		);
	});

	test("above the limit it says how many", () => {
		show({ summary: { activeCount: 5 } });
		expect(
			screen.getByText("Complete or archive 3 to make room:"),
		).toBeVisible();
	});

	test("for Reopen it names the Goal", () => {
		show({ reopen: { ...VACATION, name: "Road bike" } });
		expect(
			screen.getByText("To reopen Road bike, make room first:"),
		).toBeVisible();
	});

	test("a limit of one", () => {
		show({ items: [VACATION], summary: { activeCount: 1, limit: 1 } });
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Free includes 1 active Goal",
		);
	});

	test("its buttons name their Goal, and open Complete or Archive on it", async () => {
		const { user, onEnd } = show();
		await user.click(screen.getByRole("button", { name: "Complete Scooter" }));
		expect(onEnd).toHaveBeenLastCalledWith(REACHED, "completed");
		await user.click(screen.getByRole("button", { name: "Archive Vacation" }));
		expect(onEnd).toHaveBeenLastCalledWith(VACATION, "archived");
	});

	test("a locked one that reached its target offers Archive, never Complete", async () => {
		const locked = { ...REACHED, locked: true };
		const { user, onEnd } = show({ items: [locked] });
		expect(screen.queryByRole("button", { name: /^Complete/ })).toBeNull();
		await user.click(screen.getByRole("button", { name: "Archive Scooter" }));
		expect(onEnd).toHaveBeenCalledWith(locked, "archived");
	});

	test("Escape and a press outside close it", async () => {
		const { user, onClose } = show();
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledOnce();
		await user.click(document.body);
		expect(onClose.mock.calls.length).toBeGreaterThan(1);
	});

	test("it holds no Upgrade before M4", () => {
		show();
		expect(screen.queryByText(/Upgrade/i)).toBeNull();
	});

	test("without a limit there is nothing to show", () => {
		show({ summary: { limit: null } });
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});

test("it opens 6 px under New Goal, their right edges in line", () => {
	const rects = vi
		.spyOn(Element.prototype, "getBoundingClientRect")
		.mockImplementation(function (this: Element) {
			if (this.textContent === "New Goal")
				return new DOMRect(600, 100, 100, 38);
			return this === document.documentElement || this === document.body ?
					new DOMRect(0, 0, 1024, 768)
				:	new DOMRect(0, 0, 0, 0);
		});
	show();
	const { style } = screen.getByRole("dialog").parentElement!;
	expect([style.top, style.left]).toEqual(["144px", "700px"]);
	rects.mockRestore();
});
