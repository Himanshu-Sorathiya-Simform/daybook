import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient } from "@/hooks/__tests__/helpers";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { NetSavingsSplit } from "../NetSavingsSplit";

function renderSplit(
	savings: DashboardAnswer["savings"],
	{
		month = "2026-10",
		numberLocale = "hi-IN-u-nu-latn",
		currency = "INR" as const,
	} = {},
) {
	return render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<NetSavingsSplit
				savings={savings}
				month={month}
				currency={currency}
				numberLocale={numberLocale}
			/>
		</AppProviders>,
	);
}

const part = (container: HTMLElement, name: string) =>
	container.querySelector<HTMLElement>(`[data-part="${name}"]`);

describe("the split (BR-F08-08, D-25)", () => {
	// F08 section 5: To Goals 7,000.00, unallocated 46,832.00.
	test("names To Goals and Unallocated with their amounts", () => {
		renderSplit(dashboardAnswer().savings);
		expect(screen.getByText("Where net savings went")).toBeVisible();
		expect(screen.getByText("To Goals")).toBeVisible();
		expect(screen.getByText("₹7,000.00")).toBeVisible();
		expect(screen.getByText("Unallocated")).toBeVisible();
		expect(screen.getByText("₹46,832.00")).toBeVisible();
	});

	test("draws To Goals as its share of net savings, the rest beside it", () => {
		const { container } = renderSplit(dashboardAnswer().savings);
		expect(part(container, "to-goals")?.style.width).toBe(
			`${(700000 / 5383200) * 100}%`,
		);
		expect(part(container, "rest")).toBeInTheDocument();
		expect(part(container, "below")).toBeNull();
	});

	test("with nothing to Goals the bar is the rest alone", () => {
		const { container } = renderSplit({
			...dashboardAnswer().savings,
			toGoalsMinor: 0,
			unallocatedMinor: 5383200,
		});
		expect(part(container, "to-goals")).toBeNull();
		expect(part(container, "rest")).toBeInTheDocument();
		expect(screen.getByText("₹0.00")).toBeVisible();
	});

	test("Goals taking more than the month saved fill the bar, and Unallocated goes negative", () => {
		const { container } = renderSplit({
			...dashboardAnswer().savings,
			netMinor: 500000,
			toGoalsMinor: 700000,
			unallocatedMinor: -200000,
		});
		expect(part(container, "to-goals")?.style.width).toBe("100%");
		expect(screen.getByText("−₹2,000.00")).toBeVisible();
		expect(screen.getByText("−₹2,000.00")).toHaveClass("text-neg");
	});

	test("a month with no income and no spending is an empty split, not a failure", () => {
		const { container } = renderSplit({
			incomeMinor: 0,
			outMinor: 0,
			netMinor: 0,
			toGoalsMinor: 0,
			unallocatedMinor: 0,
			rateTenths: null,
			previous: { incomeMinor: 0, netMinor: 0, rateTenths: null },
		});
		expect(part(container, "to-goals")).toBeNull();
		expect(part(container, "below")).toBeNull();
		expect(screen.queryByText(/below zero/)).toBeNull();
	});

	test("the bar is decoration: hidden from screen readers", () => {
		const { container } = renderSplit(dashboardAnswer().savings);
		expect(part(container, "rest")?.parentElement).toHaveAttribute(
			"aria-hidden",
			"true",
		);
	});

	test("To Goals opens the month's Goal Transactions", () => {
		renderSplit(dashboardAnswer().savings);
		const link = screen.getByRole("link", {
			name: "To Goals ₹7,000.00, open these Transactions",
		});
		expect(link).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31&type=goal_contribution,goal_withdrawal",
		);
	});

	test("Unallocated is not a link", () => {
		renderSplit(dashboardAnswer().savings);
		expect(screen.getAllByRole("link")).toHaveLength(1);
	});

	test("the amounts follow the number locale", () => {
		renderSplit(dashboardAnswer().savings, { numberLocale: "de-DE" });
		expect(screen.getByText("7.000,00 ₹")).toBeVisible();
	});
});

describe("below zero (TXN-7, F08 section 5's November)", () => {
	test("draws the bar below zero, with the amount and the line", () => {
		const { container } = renderSplit(novemberAnswer().savings, {
			month: "2026-11",
		});
		expect(part(container, "below")).toBeInTheDocument();
		expect(part(container, "zero")).toBeInTheDocument();
		expect(part(container, "to-goals")).toBeNull();
		expect(screen.getByText("−₹18,420.00")).toBeVisible();
		expect(screen.getByText("−₹18,420.00")).toHaveClass("text-neg");
		expect(
			screen.getByText(
				"Net savings is below zero, so nothing is unallocated yet.",
			),
		).toBeVisible();
	});

	test("shows no To Goals or Unallocated labels, and no link", () => {
		renderSplit(novemberAnswer().savings, { month: "2026-11" });
		expect(screen.queryByText("To Goals")).toBeNull();
		expect(screen.queryByText("Unallocated")).toBeNull();
		expect(screen.queryAllByRole("link")).toHaveLength(0);
	});

	test("one cent below zero is below zero", () => {
		renderSplit(
			{ ...novemberAnswer().savings, netMinor: -1, unallocatedMinor: -1 },
			{ month: "2026-11" },
		);
		expect(screen.getByText("−₹0.01")).toBeVisible();
		expect(screen.getByText(/below zero/)).toBeVisible();
	});

	test("the title stays above both forms", () => {
		renderSplit(novemberAnswer().savings, { month: "2026-11" });
		expect(screen.getByText("Where net savings went")).toBeVisible();
	});
});

describe("Unallocated in the user's number format", () => {
	test("beside To Goals, a space after its name", () => {
		renderSplit(dashboardAnswer().savings, { numberLocale: "de-DE" });
		expect(screen.getByText("Unallocated").parentElement?.textContent).toMatch(
			/^Unallocated 46\.832,00\s₹$/,
		);
	});

	test("below zero", () => {
		renderSplit(
			{
				...dashboardAnswer().savings,
				netMinor: -500000,
				toGoalsMinor: 0,
				unallocatedMinor: -500000,
			},
			{ numberLocale: "de-DE" },
		);
		expect(screen.getByText(/5\.000,00\s₹$/)).toBeVisible();
	});
});

test("money taken back from Goals keeps To Goals in its plain colour", () => {
	renderSplit({
		...dashboardAnswer().savings,
		toGoalsMinor: -100000,
		unallocatedMinor: 5483200,
	});
	expect(screen.getByText("−₹1,000.00")).toBeVisible();
	expect(screen.getByText("−₹1,000.00")).not.toHaveClass("text-neg");
});
