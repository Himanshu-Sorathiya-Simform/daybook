import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient } from "@/hooks/__tests__/helpers";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { SavingsPanel } from "../SavingsPanel";
import { IN } from "./helpers";

function renderPanel(data: DashboardAnswer, locale = IN) {
	return render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<SavingsPanel
				data={data}
				locale={locale}
			/>
		</AppProviders>,
	);
}

/** The figure block under a label, to read its value and its note together. */
const block = (label: string) =>
	screen.getByText(label).parentElement as HTMLElement;

describe("golden October (F08 section 5, AC-F08-19)", () => {
	test("Income, Net savings and Savings rate", () => {
		renderPanel(dashboardAnswer());
		expect(block("Income")).toHaveTextContent("₹85,000.00");
		expect(block("Net savings")).toHaveTextContent("₹53,832.00");
		expect(block("Savings rate")).toHaveTextContent("63.3%");
	});

	test("each with its note against September", () => {
		renderPanel(dashboardAnswer());
		expect(block("Income")).toHaveTextContent("₹12,000.00 less than September");
		expect(block("Net savings")).toHaveTextContent(
			"₹15,119.00 less than September",
		);
		expect(block("Savings rate")).toHaveTextContent("7.8 points lower");
	});

	test("where net savings went, and the Budgets line", () => {
		renderPanel(dashboardAnswer());
		expect(screen.getByText("Where net savings went")).toBeVisible();
		expect(screen.getByText("To Goals")).toBeVisible();
		expect(screen.getByText("Budgets this month")).toBeVisible();
		expect(screen.getByText("2 over, 1 at limit, 1 near limit")).toBeVisible();
	});

	test("Income opens the month's income Transactions", () => {
		renderPanel(dashboardAnswer());
		expect(
			screen.getByRole("link", {
				name: "₹85,000.00, open these Transactions",
			}),
		).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31&type=income",
		);
	});

	test("Net savings and Savings rate are not links", () => {
		renderPanel(dashboardAnswer());
		expect(screen.getAllByRole("link")).toHaveLength(2);
	});
});

describe("golden November, to date (F08 section 5)", () => {
	test("no income yet: the rate reads — and the notes say so", () => {
		renderPanel(novemberAnswer());
		expect(block("Income")).toHaveTextContent("₹0.00");
		expect(block("Income")).toHaveTextContent("No income yet");
		expect(block("Net savings")).toHaveTextContent("−₹18,420.00");
		expect(block("Net savings")).toHaveTextContent("Below zero");
		expect(block("Savings rate")).toHaveTextContent("—");
		expect(block("Savings rate")).toHaveTextContent("No income yet");
	});

	test("all four Budgets within limit", () => {
		renderPanel(novemberAnswer());
		expect(screen.getByText("All 4 within limit")).toBeVisible();
	});

	test("the below-zero form shows", () => {
		renderPanel(novemberAnswer());
		expect(screen.getByText(/nothing is unallocated yet/)).toBeVisible();
	});
});

describe("the notes' edge cases (BR-F08-08)", () => {
	test("a previous month without income leaves the income and rate notes out, the net note stays", () => {
		const data = dashboardAnswer({
			savings: {
				...dashboardAnswer().savings,
				previous: { incomeMinor: 0, netMinor: -500000, rateTenths: null },
			},
		});
		renderPanel(data);
		expect(block("Income")).not.toHaveTextContent(/than|same/);
		expect(block("Savings rate")).not.toHaveTextContent(/points|change/);
		expect(block("Net savings")).toHaveTextContent(
			"₹58,832.00 more than September",
		);
	});

	test("the same as last month reads so", () => {
		const base = dashboardAnswer();
		renderPanel(
			dashboardAnswer({
				savings: {
					...base.savings,
					previous: {
						incomeMinor: base.savings.incomeMinor,
						netMinor: base.savings.netMinor,
						rateTenths: base.savings.rateTenths,
					},
				},
			}),
		);
		expect(block("Income")).toHaveTextContent("The same as September");
		expect(block("Net savings")).toHaveTextContent("The same as September");
		expect(block("Savings rate")).toHaveTextContent("No change");
	});

	test("a month with income but no spending saves it all: 100.0%", () => {
		const data = dashboardAnswer({
			savings: {
				...dashboardAnswer().savings,
				outMinor: 0,
				netMinor: 8500000,
				unallocatedMinor: 7800000,
				rateTenths: 1000,
			},
		});
		renderPanel(data);
		expect(block("Savings rate")).toHaveTextContent("100.0%");
	});

	test("no Budgets reads No Budgets", () => {
		renderPanel(
			dashboardAnswer({
				budgets: {
					...dashboardAnswer().budgets,
					count: 0,
					summary: { over: 0, atLimit: 0, near: 0 },
				},
			}),
		);
		expect(screen.getByText("No Budgets")).toBeVisible();
	});

	test("only some states are named", () => {
		renderPanel(
			dashboardAnswer({
				budgets: {
					...dashboardAnswer().budgets,
					summary: { over: 0, atLimit: 2, near: 0 },
				},
			}),
		);
		expect(screen.getByText("2 at limit")).toBeVisible();
	});
});

describe("formats follow the profile (BR-F02-18)", () => {
	test("a German profile reads 85.000,00 and 63,3 %", () => {
		renderPanel(dashboardAnswer(), {
			...IN,
			numberLocale: "de-DE",
			dateLocale: "de-DE",
		});
		expect(block("Income")).toHaveTextContent("85.000,00 ₹");
		expect(block("Savings rate")).toHaveTextContent("63,3");
		expect(block("Income")).toHaveTextContent("12.000,00 ₹ less than September");
	});
});

test("where net savings went is in the user's number format too", () => {
	renderPanel(dashboardAnswer(), { ...IN, numberLocale: "de-DE" });
	expect(screen.getByText("Unallocated").parentElement).toHaveTextContent(
		/46\.832,00\s₹/,
	);
});
