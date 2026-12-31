import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";

import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { BudgetsWidget } from "../BudgetsWidget";
import { InRouter, IN, routerFake } from "./helpers";

function show(data = dashboardAnswer()) {
	const router = routerFake();
	const view = render(
		<InRouter
			pathname="/dashboard"
			router={router}
		>
			<BudgetsWidget
				data={data}
				locale={IN}
			/>
		</InRouter>,
	);
	return { router, ...view, user: userEvent.setup() };
}

const noBudgets = (changes = {}) => {
	const answer = dashboardAnswer();
	return dashboardAnswer({
		budgets: {
			...answer.budgets,
			count: 0,
			top: [],
			unbudgeted: [],
			...changes,
		},
	});
};

describe("Budgets on golden October (BR-F08-09, AC-F08-32)", () => {
	test("is a section titled Budgets, with View all opening the month's Budgets", () => {
		show();
		expect(screen.getByRole("region", { name: "Budgets" })).toBeVisible();
		expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
			"href",
			"/budgets?month=2026-10",
		);
	});

	test("shows the 4 budgeted categories as bars in the answer's order", () => {
		show();
		const bars = screen
			.getAllByRole("link")
			.filter((link) => link.getAttribute("href")?.includes("cat="));
		expect(bars.map((bar) => bar.getAttribute("href"))).toEqual([
			"/transactions?from=2026-10-01&to=2026-10-31&cat=entertainment",
			"/transactions?from=2026-10-01&to=2026-10-31&cat=food",
			"/transactions?from=2026-10-01&to=2026-10-31&cat=shopping",
			"/transactions?from=2026-10-01&to=2026-10-31&cat=transportation",
		]);
	});

	test("each bar is named by its category, headline and figures, the state in words", () => {
		show();
		expect(
			screen.getByRole("link", {
				name: "Food, Over by ₹1,220.00, ₹6,220.00 of ₹5,000.00 · 124.4% · Over budget",
			}),
		).toBeVisible();
		expect(
			screen.getByRole("link", {
				name: "Transportation, ₹200.00 left, ₹1,800.00 of ₹2,000.00 · 90.0% · Nearing limit",
			}),
		).toBeVisible();
	});

	test("the headline is in the state's colour: over, at limit, nearing", () => {
		show();
		expect(screen.getByText("Over by ₹1,220.00")).toHaveClass("text-neg");
		expect(screen.getByText("₹0.00 left")).toHaveClass("text-warn");
		expect(screen.getByText("₹200.00 left")).toHaveClass("text-warn");
	});

	test("shows each bar's figures line", () => {
		show();
		expect(
			screen.getByText("₹3,000.00 of ₹3,000.00 · 100.0% · At limit"),
		).toBeVisible();
	});

	test("a past month's bars carry no mark for today", () => {
		const { container } = show();
		expect(container.querySelectorAll("[data-part='today']")).toHaveLength(0);
	});

	test("the current month's bars each carry today's mark", () => {
		const { container } = show(novemberAnswer());
		expect(container.querySelectorAll("[data-part='today']")).toHaveLength(4);
	});

	test("Total budgeted is ₹13,168.00 of ₹11,000.00, over by ₹2,168.00 in the over colour", () => {
		show();
		expect(screen.getByText("Total budgeted")).toBeVisible();
		expect(screen.getByText("₹13,168.00 of ₹11,000.00")).toBeVisible();
		expect(screen.getByText("Over by ₹2,168.00")).toHaveClass("text-neg");
	});

	test("under the limit the total reads what is left, in the plain ink", () => {
		const answer = dashboardAnswer();
		show(
			dashboardAnswer({
				budgets: {
					...answer.budgets,
					overall: { ...answer.budgets.overall, spentMinor: 500000 },
				},
			}),
		);
		const left = screen.getByText("₹6,000.00 left");
		expect(left).not.toHaveClass("text-neg");
	});

	test("Not budgeted names Housing, with Add a Budget opening the month's Budgets", () => {
		show();
		expect(screen.getByText("Not budgeted: Housing ₹18,000.00")).toBeVisible();
		expect(screen.getByRole("link", { name: "Add a Budget" })).toHaveAttribute(
			"href",
			"/budgets?month=2026-10",
		);
	});

	test("the line is left out when every category with spending has a Budget", () => {
		const answer = dashboardAnswer();
		show(dashboardAnswer({ budgets: { ...answer.budgets, unbudgeted: [] } }));
		expect(screen.queryByText(/Not budgeted/)).toBeNull();
		expect(screen.queryByRole("link", { name: "Add a Budget" })).toBeNull();
	});

	test("more than two unbudgeted categories end in 'and N more'", () => {
		const answer = dashboardAnswer();
		show(
			dashboardAnswer({
				budgets: {
					...answer.budgets,
					unbudgeted: [
						{ category: "housing", outMinor: 1800000 },
						{ category: "travel", outMinor: 5000 },
						{ category: "health", outMinor: 300 },
						{ category: "loans", outMinor: 200 },
					],
				},
			}),
		);
		expect(
			screen.getByText(
				"Not budgeted: Housing ₹18,000.00, Travel ₹50.00 and 2 more",
			),
		).toBeVisible();
	});

	test("the bars take no underline on hover and keep the ink; the links keep their underline as it is", () => {
		show();
		const bar = screen.getAllByRole("link")[1]!;
		expect(bar).toHaveClass("no-underline", "hover:no-underline", "text-ink");
		for (const name of ["View all", "Add a Budget"])
			expect(screen.getByRole("link", { name })).toHaveClass(
				"underline",
				"hover:decoration-1",
				"hover:text-accent-hover",
			);
	});
});

describe("a month without Budgets (BR-F08-09, AC-F08-32)", () => {
	test("reads No Budgets for October 2026. with Add a Budget, and shows no bar or total", () => {
		show(noBudgets());
		expect(screen.getByText("No Budgets for October 2026.")).toBeVisible();
		expect(screen.getByRole("button", { name: "Add a Budget" })).toBeVisible();
		expect(screen.queryByText("Total budgeted")).toBeNull();
		expect(screen.queryByText(/Not budgeted/)).toBeNull();
	});

	test("Add a Budget opens the month's Budgets", async () => {
		const { router, user } = show(noBudgets());
		await user.click(screen.getByRole("button", { name: "Add a Budget" }));
		expect(router.push).toHaveBeenCalledExactlyOnceWith(
			"/budgets?month=2026-10",
		);
	});

	test("View all still opens the month's Budgets", () => {
		show(noBudgets());
		expect(
			within(screen.getByRole("region")).getByRole("link", {
				name: "View all",
			}),
		).toHaveAttribute("href", "/budgets?month=2026-10");
	});

	test("a month with unbudgeted spending only still says there are no Budgets", () => {
		show(noBudgets({ unbudgeted: [{ category: "housing", outMinor: 100 }] }));
		expect(screen.getByText("No Budgets for October 2026.")).toBeVisible();
	});
});

test("with no Budgets the line starts at the left, as the rows do", () => {
	show(noBudgets());
	expect(screen.getByText(/^No Budgets/i).parentElement).toHaveClass(
		"items-start",
		"text-left",
	);
});

test("each bar is filled to its own share of the limit", () => {
	const { container } = show();
	const widths = [
		...container.querySelectorAll<HTMLElement>("[data-part='fill']"),
	].map((fill) => fill.style.width);
	expect(widths).toHaveLength(4);
	expect(new Set(widths).size).toBeGreaterThan(1);
});
