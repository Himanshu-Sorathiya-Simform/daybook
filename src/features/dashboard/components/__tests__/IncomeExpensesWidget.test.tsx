import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { IncomeExpensesWidget } from "../IncomeExpensesWidget";
import { InRouter, IN, routerFake } from "./helpers";

function show() {
	const router = routerFake();
	render(
		<InRouter
			pathname="/dashboard"
			router={router}
		>
			<IncomeExpensesWidget
				data={dashboardAnswer()}
				locale={IN}
			/>
		</InRouter>,
	);
	return { router, user: userEvent.setup() };
}

describe("Income vs expenses (BR-F08-12, D-654, AC-F08-33)", () => {
	test("is a section titled Income vs expenses", () => {
		show();
		expect(
			screen.getByRole("region", { name: "Income vs expenses" }),
		).toBeVisible();
	});

	test("draws the chart with the spec's label, at its reserved 232 px", () => {
		show();
		const chart = screen.getByTestId("chart");
		expect(chart).toHaveAccessibleName(
			"Income and spending for the last 12 months. View as table for figures.",
		);
		expect(chart).toHaveAttribute("data-height", "232");
	});

	test("gives the chart 12 months of both series", () => {
		show();
		const option = JSON.parse(screen.getByTestId("chart").dataset["option"]!);
		expect(option.series).toHaveLength(2);
		expect(option.series[0].data).toHaveLength(12);
		expect(option.series[0].name).toBe("Income");
		expect(option.series[1].name).toBe("Spending");
	});

	test("shows a legend of Income and Spending", () => {
		const { container } = render(
			<InRouter
				pathname="/dashboard"
				router={routerFake()}
			>
				<IncomeExpensesWidget
					data={dashboardAnswer()}
					locale={IN}
				/>
			</InRouter>,
		);
		expect(
			container.querySelector("[data-part='income-key']")?.parentElement,
		).toHaveTextContent("Income");
		expect(
			container.querySelector("[data-part='spending-key']")?.parentElement,
		).toHaveTextContent("Spending");
		expect(container.querySelector("[data-part='income-key']")).toHaveClass(
			"bg-accent",
		);
		expect(container.querySelector("[data-part='spending-key']")).toHaveClass(
			"bg-bar",
		);
	});

	test("pressing October's Income bar opens October's income Transactions", async () => {
		const { router, user } = show();
		await user.click(screen.getByRole("button", { name: "mark 0 11" }));
		expect(router.push).toHaveBeenCalledExactlyOnceWith(
			"/transactions?from=2026-10-01&to=2026-10-31&type=income",
		);
	});

	test("pressing September's Spending bar opens its expenses and refunds", async () => {
		const { router, user } = show();
		await user.click(screen.getByRole("button", { name: "mark 1 10" }));
		expect(router.push).toHaveBeenCalledExactlyOnceWith(
			"/transactions?from=2026-09-01&to=2026-09-30&type=expense,refund",
		);
	});

	test("View as table lists the 12 months with both figures", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "View as table" }));
		const table = screen.getByRole("table", {
			name: "Income and spending, the last 12 months",
		});
		expect(within(table).getAllByRole("row")).toHaveLength(13);
		expect(
			screen.getAllByRole("columnheader").map((header) => header.textContent),
		).toEqual(["Month", "Income", "Spending"]);
		const october = within(table).getByRole("row", { name: /October 2026/ });
		expect(october).toHaveTextContent("₹85,000.00");
		expect(october).toHaveTextContent("₹31,168.00");
		expect(screen.queryByTestId("chart")).toBeNull();
	});

	test("View as chart goes back to the chart", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "View as table" }));
		await user.click(screen.getByRole("button", { name: "View as chart" }));
		expect(screen.getByTestId("chart")).toBeVisible();
		expect(screen.queryByRole("table")).toBeNull();
	});

	test("the table is the way to the figures without a pointer: it opens by keyboard", async () => {
		const { user } = show();
		await user.tab();
		await user.keyboard("{Enter}");
		expect(screen.getByRole("table")).toBeVisible();
	});
});

test("View as table is a small quiet button", () => {
	show();
	expect(screen.getByRole("button", { name: "View as table" })).toHaveClass(
		"h-8",
		"border-transparent",
		"text-accent",
	);
});
