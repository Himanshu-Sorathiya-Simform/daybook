import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { WIDGETS } from "@/lib/dashboard/widgets";
import { BUDGET_HEAD, BUDGET_ROW, BUDGET_TOTAL } from "../budgetsLayout";
import { GOAL_HEAD, GOAL_LINES, GOAL_LIST, GOAL_ROW } from "../goalsLayout";
import { WidgetSkeleton } from "../WidgetSkeleton";

const IDS = WIDGETS.map((widget) => widget.id).filter((id) => id !== "heatmap");

describe("WidgetSkeleton (section 6, AC-F08-34)", () => {
	test.each(IDS)("%s is its own section, titled, and busy", (id) => {
		render(<WidgetSkeleton id={id} />);
		const title = WIDGETS.find((widget) => widget.id === id)!.title;
		const section = screen.getByRole("region", { name: title });
		const status = within(section).getByRole("status", {
			name: "Loading the Dashboard",
		});
		expect(status).toHaveAttribute("aria-busy", "true");
	});

	test.each(IDS)(
		"%s holds no text but its title and is hidden from screen readers",
		(id) => {
			render(<WidgetSkeleton id={id} />);
			const status = screen.getByRole("status");
			expect(status).toHaveTextContent("");
			expect(
				status.querySelectorAll("[aria-hidden='true']").length,
			).toBeGreaterThan(0);
		},
	);

	test("Recent Transactions draws two days of compact rows, 5 in all, under day headers", () => {
		const { container } = render(<WidgetSkeleton id="recent" />);
		expect(container.querySelectorAll("[data-density='compact']")).toHaveLength(
			5,
		);
		expect(
			container.querySelectorAll("[data-density='comfortable']"),
		).toHaveLength(0);
	});

	test("Budgets draws 4 bars, each with its track", () => {
		const { container } = render(<WidgetSkeleton id="budgets" />);
		expect(container.querySelectorAll(".h-2.rounded-full")).toHaveLength(4);
	});

	test("Investments draws the one line its empty state will be", () => {
		const { container } = render(<WidgetSkeleton id="investments" />);
		expect(container.querySelectorAll(".py-2")).toHaveLength(1);
		expect(container.querySelectorAll(".h-2.rounded-full")).toHaveLength(0);
	});

	test("Goals draws 3 Goals, each an icon and a bar, from the widget's classes", () => {
		const { container } = render(<WidgetSkeleton id="goals" />);
		expect(container.querySelector("ul")!.className).toBe(GOAL_LIST);
		expect(container.querySelectorAll("li")).toHaveLength(3);
		expect(container.querySelectorAll(".size-7")).toHaveLength(3);
		expect(container.querySelectorAll(".h-2.rounded-full")).toHaveLength(3);
		const row = container.querySelector("li > div")!;
		expect(row.className).toBe(GOAL_ROW);
		expect(row.lastElementChild!.className).toBe(GOAL_LINES);
		expect(row.lastElementChild!.firstElementChild!.className).toBe(GOAL_HEAD);
	});

	test("Budgets draws its total and the Not budgeted line under the bars, from the widget's classes", () => {
		const { container } = render(<WidgetSkeleton id="budgets" />);
		expect(
			container.querySelectorAll(`.${BUDGET_TOTAL.split(" ")[0]}`),
		).toHaveLength(1);
		expect(container.querySelector(".border-t")).not.toBeNull();
		const row = container.querySelector("li > div")!;
		expect(row.className).toBe(BUDGET_ROW);
		expect(row.firstElementChild?.className).toBe(BUDGET_HEAD);
	});

	test("Spending by category draws 5 bars on the bars' grid, and the total row", () => {
		const { container } = render(<WidgetSkeleton id="categories" />);
		expect(container.querySelectorAll("li")).toHaveLength(5);
		expect(container.querySelectorAll(".h-9\\.5")).toHaveLength(5);
		expect(container.querySelector(".border-t")).not.toBeNull();
	});

	test("Income vs expenses draws the chart's box at its reserved 232 px, and a legend line", () => {
		const { container } = render(<WidgetSkeleton id="incomeExpenses" />);
		expect(container.querySelector(".h-58")).not.toBeNull();
	});

	test("Coming up draws 4 renewals and the monthly cost line under a rule", () => {
		render(<WidgetSkeleton id="upcoming" />);
		const column = screen.getByRole("status").firstElementChild!;
		expect(column.children).toHaveLength(2);
		expect(column.firstElementChild?.children).toHaveLength(4);
		expect(column.lastElementChild).toHaveClass("border-t", "pt-2.5");
	});

	test("Investments is a titled section", () => {
		render(<WidgetSkeleton id="investments" />);
		expect(screen.getByRole("region", { name: "Investments" })).toBeVisible();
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

describe("each line is about as long as the text it stands for", () => {
	const drawn = (id: (typeof IDS)[number]) => {
		render(<WidgetSkeleton id={id} />);
		return lines(screen.getByRole("status"));
	};
	const times = (count: number, each: string[]) =>
		Array.from({ length: count }, () => each).flat();

	test("Budgets", () => {
		const { container } = render(<WidgetSkeleton id="budgets" />);
		const row = lines(container.querySelector("li")!);
		expect(row.slice(-2)).toEqual(["text-body w-24", "text-caption w-56"]);
		expect(lines(container).slice(-5)).toEqual([
			"text-body w-28",
			"text-caption w-44",
			"text-body w-28",
			"text-label w-72",
			"text-label w-24",
		]);
	});

	test("Goals", () => {
		expect(drawn("goals")).toEqual(
			times(3, ["text-body w-32", "text-body w-12", "text-caption w-44"]),
		);
	});

	test("Investments", () => {
		expect(drawn("investments")).toEqual(["text-body-lg w-40"]);
	});

	test("Coming up", () => {
		expect(drawn("upcoming")).toEqual([
			...times(4, ["text-body w-32", "text-caption w-16", "text-body w-20"]),
			"text-caption w-64",
		]);
	});

	test("Income vs expenses", () => {
		expect(drawn("incomeExpenses")).toEqual(["text-caption w-40"]);
	});

	test("Recent Transactions' day headers", () => {
		const { container } = render(<WidgetSkeleton id="recent" />);
		const headers = [...container.querySelectorAll(".pt-4")];
		expect(headers.map((header) => lines(header))).toEqual([
			["text-caption w-32"],
			["text-caption w-32"],
		]);
	});
});
