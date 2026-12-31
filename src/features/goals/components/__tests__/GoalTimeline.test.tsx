import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { percentAt } from "../../lib/axis";
import { timelineAxis, timelineRow, timelineTicks } from "../../lib/timeline";
import { GoalTimeline } from "../GoalTimeline";
import { draw } from "./draw";

const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const F = GOLDEN_FORMATS;

function show(goals: GoalItem[] = [VACATION, FUND], selected: string | null = null) {
	const onSelect = vi.fn();
	const view = draw(
		<GoalTimeline
			goals={goals}
			formats={F}
			selected={selected}
			onSelect={onSelect}
		/>,
	);
	const axis = timelineAxis(goals, F);
	const rows = screen.getAllByRole("row");
	const part = (name: string, at = 0) =>
		rows[at]!.querySelector<HTMLElement>(`[data-part="${name}"]`);
	return { ...view, onSelect, axis, rows, part };
}
/** Where a text stands: the share before it, or after it when it ends there. */
const placeOf = (text: string) => {
	const line = screen.getByText(text).parentElement!;
	return {
		at: (line.firstElementChild as HTMLElement).style.flexBasis,
		isBefore: line.classList.contains("flex-row-reverse"),
		line,
	};
};

describe("GoalTimeline (BR-F06-37)", () => {
	test("a row for each Goal: its name, what is left, and all of it in one reading", () => {
		const { rows, axis } = show();
		expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual(
			[VACATION, FUND].map((goal) => timelineRow(goal, axis, F).name),
		);
		expect(within(rows[0]!).getByText("Vacation")).toHaveClass("truncate");
		expect(within(rows[0]!).getByText("₹25,000.00 to go")).toBeVisible();
	});

	test("the bar, the dots, the ring where it is reached and the mark at its date, each at its place", () => {
		const { part, axis } = show();
		const { bar, dots, date } = timelineRow(VACATION, axis, F);
		const color = "var(--goal-teal)";
		expect(part("bar")!.style).toMatchObject({
			left: percentAt(bar.from),
			width: percentAt(bar.to - bar.from),
			background: color,
		});
		expect(part("dots")!.style.left).toBe(percentAt(bar.to));
		expect(part("dots")!.style.width).toBe(percentAt(dots!.to - bar.to));
		expect(part("dots")!.getAttribute("style")).toContain(`3px dotted ${color}`);
		expect(part("reached")!.style.left).toBe(percentAt(dots!.to));
		expect(part("reached")!.getAttribute("style")).toContain(
			`2.5px solid ${color}`,
		);
		expect(part("date")!.style.left).toBe(percentAt(date!.at));
	});

	test("a bar of a Goal started later than the axis is as long as its own time", () => {
		const later = goalItem("vacation", {
			record: { id: "later", createdAt: "2026-10-20T06:00:00.000Z" },
		});
		const { part, axis } = show([FUND, later]);
		const { bar } = timelineRow(later, axis, F);
		expect(bar.from).toBeGreaterThan(0);
		expect(part("bar", 1)!.style.width).toBe(percentAt(bar.to - bar.from));
	});

	test("its texts stay apart when read as one", () => {
		const { rows } = show();
		expect(rows[0]!.textContent).toBe(
			"Vacation ₹25,000.00 to go 31 Mar 2027 Sept 2027 at your pace, 6 months late",
		);
	});

	test("the months stand over the axis, in the columns the rows have", () => {
		const { container, rows } = show();
		const columns = "grid-cols-[9.375rem_minmax(0,1fr)]";
		const tick = container.querySelector("[data-part=tick]")!;
		expect(tick.closest("[aria-hidden=true]")).toHaveClass("grid", columns);
		expect(rows[0]).toHaveClass("grid", columns);
	});

	test("once measured, the months are spaced for the width there is", () => {
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		);
		const box = vi
			.spyOn(HTMLElement.prototype, "getBoundingClientRect")
			.mockReturnValue(new DOMRect(0, 0, 1300, 26));
		const { container, axis } = show();
		const names = [...container.querySelectorAll("[data-part=tick]")].map(
			(tick) => tick.textContent,
		);
		expect(names).toEqual(
			timelineTicks(axis, 1300, F).map(({ label }) => label),
		);
		expect(names.length).toBeGreaterThan(timelineTicks(axis, 480, F).length);
		box.mockRestore();
		vi.unstubAllGlobals();
	});

	test("the date and the note stand where their marks are", () => {
		const { axis } = show();
		const { date, note } = timelineRow(VACATION, axis, F);
		expect(placeOf(date!.text)).toMatchObject({
			at: percentAt(date!.at),
			isBefore: false,
		});
		expect(placeOf(note.text).at).toBe(percentAt(note.at));
		expect(placeOf(note.text).line).not.toHaveClass("ps-2");
	});

	test("without a date there is no mark and no date", () => {
		const { part, rows } = show([FUND]);
		expect(part("date")).toBeNull();
		expect(rows[0]!.querySelector(".-top-px")).toBeNull();
		expect(part("dots")).not.toBeNull();
	});

	test("a date that passed ends before its mark, clear of today", () => {
		const past = goalItem("vacation", { record: { targetDate: "2026-10-10" } });
		const { axis } = show([past]);
		const { date } = timelineRow(past, axis, F);
		expect(placeOf(date!.text)).toMatchObject({
			at: percentAt(1 - date!.at),
			isBefore: true,
		});
	});

	test("without a pace there are no dots, and the note stands beside today's line", () => {
		const idle = goalItem("vacation", {
			money: { recentMonthsMinor: [0, 0, 0] },
		});
		const { part, axis } = show([idle]);
		expect(part("dots")).toBeNull();
		expect(part("reached")).toBeNull();
		const { note } = timelineRow(idle, axis, F);
		expect(placeOf(note.text).line).toHaveClass("ps-2");
	});

	test("what lies past the end has its dots and its date, but no ring and no mark", () => {
		const far = goalItem("vacation", {
			record: { targetDate: "2036-01-31" },
			money: { recentMonthsMinor: [100, 100, 100] },
			item: { projectedMonth: "2040-01" },
		});
		const { part, axis } = show([far]);
		expect(part("dots")).not.toBeNull();
		expect(part("reached")).toBeNull();
		expect(part("date")).toBeNull();
		expect(
			screen.getByText(timelineRow(far, axis, F).date!.text),
		).toBeInTheDocument();
	});

	test("the months are named along the axis, spaced for 480 pixels until it is measured", () => {
		const { container, axis } = show();
		const ticks = [
			...container.querySelectorAll<HTMLElement>("[data-part=tick]"),
		];
		const measured = timelineTicks(axis, 0, F);
		const expected =
			ticks.length === measured.length ?
				measured
			:	timelineTicks(axis, 480, F);
		expect(ticks.map((tick) => [tick.textContent, tick.style.left])).toEqual(
			expected.map(({ label, at }) => [label, percentAt(at)]),
		);
		expect(ticks[0]?.closest("[aria-hidden=true]")).not.toBeNull();
	});

	test("the line of today runs through every row, and the key says what is what", () => {
		const { container, axis } = show();
		const today = container.querySelector<HTMLElement>("[data-part=today]")!;
		expect(today.style.left).toBe(percentAt(axis.place(F.today)));
		expect(today.closest("[aria-hidden=true]")).not.toBeNull();
		for (const text of [
			"Bar: saving so far",
			"Dots: at your pace",
			"Mark: your date",
			"Line: today",
		])
			expect(screen.getByText(text)).toBeVisible();
	});

	test("it is one list of single choice, and pressing a row selects its Goal", async () => {
		const { user, onSelect, rows } = show([VACATION, FUND], FUND.id);
		expect(screen.getByRole("grid", { name: "Active" })).toBeVisible();
		expect(rows.map((row) => row.getAttribute("aria-selected"))).toEqual([
			"false",
			"true",
		]);
		await user.click(screen.getByText("Vacation"));
		expect(onSelect).toHaveBeenCalledExactlyOnceWith(VACATION.id);
	});
});
