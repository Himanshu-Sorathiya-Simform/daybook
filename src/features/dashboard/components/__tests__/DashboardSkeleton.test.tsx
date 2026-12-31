import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { STRIP_HEIGHT } from "@/components/data/DayStrip";
import { testClient } from "@/hooks/__tests__/helpers";
import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { DashboardSkeleton } from "../DashboardSkeleton";
import { MonthSummary } from "../MonthSummary";
import {
	FIGURES_GRID,
	SAVINGS_COLUMN,
	SPLIT_COLUMN,
	SUMMARY_FRAME,
} from "../summaryLayout";
import { IN } from "./helpers";

const part = (container: HTMLElement, name: string) =>
	container.querySelector<HTMLElement>(`[data-part="${name}"]`) as HTMLElement;

/** The text size each line of a skeleton stands for, in the order the lines come. */
const sizes = (root: Element) =>
	[...root.querySelectorAll<HTMLElement>(".h-lh")].map(
		(line) => [...line.classList].find((name) => /^text-/.test(name)) ?? "",
	);

describe("DashboardSkeleton (section 6)", () => {
	test("is one busy status, named for what loads", () => {
		render(<DashboardSkeleton />);
		const status = screen.getByRole("status", { name: "Loading the Dashboard" });
		expect(status).toHaveAttribute("aria-busy", "true");
	});

	test("says nothing else to a screen reader: every bar is hidden", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(container).toHaveTextContent("");
		for (const bar of container.querySelectorAll("span:not(.flex-1)")) {
			expect(bar.closest("[aria-hidden='true']")).not.toBeNull();
		}
	});

	test("has no controls to reach", () => {
		render(<DashboardSkeleton />);
		expect(screen.queryAllByRole("button")).toHaveLength(0);
		expect(screen.queryAllByRole("link")).toHaveLength(0);
		expect(screen.queryAllByRole("radio")).toHaveLength(0);
	});

	test("is one section on the summary's own frame", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(container.querySelectorAll("section")).toHaveLength(1);
		expect(container.querySelector("section")?.className).toContain(
			SUMMARY_FRAME,
		);
	});
});

describe("the left half mirrors Spent in, its figure and the strip", () => {
	test("has the heading row with the Strip view control's place, the figure, the comparison, the strip and the hint", () => {
		const { container } = render(<DashboardSkeleton />);
		const left = part(container, "spending");
		expect(sizes(left)).toEqual([
			"text-body-lg", // Spent in …
			"text-readout", // the figure
			"text-body-lg", // the comparison
			"text-caption", // the hint
		]);
		expect(left.querySelector(".h-7\\.5")).not.toBeNull();
	});

	test("the control's place is 30px: the real small control's 26px options and its 2px padding", () => {
		const { container } = render(<DashboardSkeleton />);
		const place = part(container, "spending").querySelector(".h-7\\.5");
		expect(place).toHaveClass("h-7.5", "rounded-control");
	});

	test("the strip is a column for each day of a long month, as tall as the real strip", () => {
		const { container } = render(<DashboardSkeleton />);
		const strip = part(container, "strip");
		expect(strip.children).toHaveLength(31);
		expect(strip.style.gridTemplateColumns).toBe("repeat(31, minmax(0, 1fr))");
		expect(strip.style.height).toBe(`${STRIP_HEIGHT}px`);
		expect(STRIP_HEIGHT).toBe(112.5);
		expect(strip).toHaveAttribute("aria-hidden", "true");
	});

	test("the strip's bars have varied heights, like days of spending", () => {
		const { container } = render(<DashboardSkeleton />);
		const heights = new Set(
			[...part(container, "strip").children].map((bar) =>
				[...bar.classList].find((name) => /^h-\[/.test(name)),
			),
		);
		expect(heights.size).toBeGreaterThan(3);
	});

	test("the strip sits where the real one does: the same offset under the comparison", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(part(container, "strip")).toHaveClass("mt-5.5");
	});
});

describe("the right half mirrors the figures, the split and the Budgets line", () => {
	test("is the savings column", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(part(container, "savings").className).toBe(SAVINGS_COLUMN);
	});

	test("has three figures, each a label, a figure and a note, on the figures' grid", () => {
		const { container } = render(<DashboardSkeleton />);
		const figures = container.querySelectorAll('[data-part="figure"]');
		expect(figures).toHaveLength(3);
		for (const figure of figures) {
			expect(sizes(figure)).toEqual([
				"text-label",
				"text-figure",
				"text-caption",
			]);
		}
		expect(figures[0]?.parentElement?.className).toBe(FIGURES_GRID);
	});

	test("has the split: its title, a bar 10px high, and the two amounts", () => {
		const { container } = render(<DashboardSkeleton />);
		const split = part(container, "split");
		expect(split.className).toBe(SPLIT_COLUMN);
		expect(sizes(split)).toEqual(["text-label", "text-label", "text-label"]);
		expect(split.querySelector(".h-2\\.5")).not.toBeNull();
	});

	test("the split's bar is two segments with a gap, as the real one is: To Goals and the rest", () => {
		const { container } = render(<DashboardSkeleton />);
		const bar = part(container, "split").querySelector(".h-2\\.5")!;
		expect(bar).toHaveClass("flex", "gap-0.75");
		expect(bar.children).toHaveLength(2);
		for (const segment of bar.children)
			expect(segment).toHaveClass("rounded-[5px]");
		expect(bar.children[1]).toHaveClass("flex-1");
	});

	test("has the Budgets line: its label and the counts", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(sizes(part(container, "budgets"))).toEqual([
			"text-label",
			"text-body",
		]);
		expect(part(container, "budgets")).toHaveClass(
			"flex",
			"items-baseline",
			"gap-2.5",
		);
	});
});

// The skeleton is only right if it is the summary: the same grid, the same text sizes, the
// same order. These compare it with the real one, rendered.
describe("is the same shape as the real summary (section 6)", () => {
	function real() {
		return render(
			<AppProviders
				navigate={() => {}}
				queryClient={testClient()}
			>
				<MonthSummary
					data={dashboardAnswer()}
					locale={IN}
					stripView="daily"
					onStripViewChange={() => {}}
				/>
			</AppProviders>,
		);
	}

	test("the section is drawn with the same classes", () => {
		const skeleton = render(<DashboardSkeleton />).container.querySelector(
			"section",
		);
		const summary = real().container.querySelector("section");
		expect(skeleton?.className).toBe(summary?.className);
	});

	test("the savings column and the figures' grid are drawn with the same classes", () => {
		const { container } = real();
		expect(
			screen.getByText("Income").closest(`[class="${SAVINGS_COLUMN}"]`),
		).not.toBeNull();
		expect(container.querySelector(`[class="${FIGURES_GRID}"]`)).not.toBeNull();
		expect(container.querySelector(`[class="${SPLIT_COLUMN}"]`)).not.toBeNull();
	});

	test("the figures' labels, values and notes are the text sizes the skeleton stands in for", () => {
		real();
		const label = screen.getByText("Income");
		expect(label).toHaveClass("text-label");
		expect(label.nextElementSibling).toHaveClass("text-figure");
		expect(label.nextElementSibling?.nextElementSibling).toHaveClass(
			"text-caption",
		);
	});

	test("the spending half's lines are the sizes the skeleton stands in for", () => {
		real();
		expect(screen.getByText("Spent in October 2026")).toHaveClass(
			"text-body-lg",
		);
		expect(
			screen.getByText("₹3,119.00 more than September (+11.1%)"),
		).toHaveClass("text-body-lg");
		expect(screen.getByText(/Select a day to see its Transactions/)).toHaveClass(
			"text-caption",
		);
	});

	test("the Budgets line is a label and a body line, as in the skeleton", () => {
		real();
		expect(screen.getByText("Budgets this month")).toHaveClass("text-label");
		expect(screen.getByText("2 over, 1 at limit, 1 near limit")).toHaveClass(
			"text-body",
		);
	});

	test("the real strip is as tall as the skeleton's", () => {
		real();
		const group = screen.getByRole("group", { name: "Daily spending" });
		const heights = [15, 64, 1.5, 18, 14];
		expect(heights.reduce((sum, height) => sum + height, 0)).toBe(STRIP_HEIGHT);
		expect(group.querySelector("button")).toBeInTheDocument();
	});

	test("the real control is 30px tall, the height the skeleton leaves", () => {
		real();
		const group = screen.getByRole("radiogroup", { name: "Strip view" });
		expect(group).toHaveClass("p-0.5", "rounded-control");
		// h-6.5 options (26px) inside p-0.5 (2px a side) make 30px, the skeleton's h-7.5.
		expect(group.querySelector(".h-6\\.5")).not.toBeNull();
		const skeleton = render(<DashboardSkeleton />).container;
		expect(skeleton.querySelector(".h-7\\.5")).toHaveClass("h-7.5");
	});
});

/** Each line's text size and its width, in the order the lines come. */
const lines = (root: Element) =>
	[...root.querySelectorAll<HTMLElement>(".h-lh")].map((line) =>
		[
			[...line.classList].find((name) => /^text-/.test(name)),
			[...(line.firstElementChild?.classList ?? [])].find((name) =>
				/^w-/.test(name),
			),
		].join(" "),
	);

test("each line is about as long as the text it stands for", () => {
	const { container } = render(<DashboardSkeleton />);
	expect(lines(container)).toEqual([
		"text-body-lg w-44",
		"text-readout w-72",
		"text-body-lg w-64",
		"text-caption w-3/4",
		...["w-16", "w-24", "w-20"].flatMap((label) => [
			`text-label ${label}`,
			"text-figure w-28",
			"text-caption w-32",
		]),
		"text-label w-40",
		"text-label w-28",
		"text-label w-32",
		"text-label w-32",
		"text-body w-40",
	]);
});

test("the strip's bars are of the 15 heights, over and over", () => {
	const { container } = render(<DashboardSkeleton />);
	const heights = [...part(container, "strip").children].map(
		(bar) => [...bar.classList].find((name) => name.startsWith("h-[")) ?? "",
	);
	const run = [60, 6, 6, 25, 10, 6, 35, 6, 15, 6, 20, 12, 6, 28, 6].map(
		(height) => `h-[${height}%]`,
	);
	expect(heights).toEqual([...run, ...run, run[0]]);
});
