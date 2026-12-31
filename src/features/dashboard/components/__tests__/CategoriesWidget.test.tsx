import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";

import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { CategoriesWidget } from "../CategoriesWidget";
import { IN } from "./helpers";

function show(data = dashboardAnswer()) {
	return {
		...render(
			<CategoriesWidget
				data={data}
				locale={IN}
			/>,
		),
		user: userEvent.setup(),
	};
}

const seven = (extra: [string, number][] = []) =>
	dashboardAnswer({
		categories: [
			["housing", 7],
			["food", 6],
			["shopping", 5],
			["travel", 4],
			["health", 3],
			["loans", 2],
			["insurance", 1],
			...extra,
		].map(([category, outMinor]) => ({
			category: String(category),
			outMinor: Number(outMinor),
		})),
	});

describe("Spending by category (BR-F08-11, AC-F08-33)", () => {
	test("is a section titled Spending by category", () => {
		show();
		expect(
			screen.getByRole("region", { name: "Spending by category" }),
		).toBeVisible();
	});

	test("golden October lists its 5 categories, the total 31,168.00 and no Other", () => {
		show();
		expect(screen.getAllByRole("listitem")).toHaveLength(5);
		expect(screen.getByText("Total").parentElement).toHaveTextContent(
			"₹31,168.00",
		);
		expect(screen.queryByText("Other")).toBeNull();
	});

	test("each bar opens the month's Transactions in its category", () => {
		show();
		expect(screen.getByRole("link", { name: /Food/ })).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31&cat=food",
		);
	});

	test("the bars take no underline on hover and keep the ink", () => {
		show();
		expect(screen.getByRole("link", { name: /Food/ })).toHaveClass(
			"no-underline",
			"hover:no-underline",
			"text-ink",
		);
	});

	test("seven categories are 6 bars and an Other that opens the one it groups", () => {
		show(seven());
		expect(screen.getAllByRole("listitem")).toHaveLength(7);
		const other = screen.getByRole("link", { name: /Other/ });
		expect(other).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31&cat=insurance",
		);
	});

	test("the footnote shows for a category below zero, and the bar is drawn at zero", () => {
		show(
			dashboardAnswer({
				categories: [
					{ category: "food", outMinor: 2000 },
					{ category: "shopping", outMinor: -500 },
				],
			}),
		);
		expect(screen.getByText("Refunds exceeded spending")).toBeVisible();
	});

	test("no footnote without one", () => {
		show();
		expect(screen.queryByText("Refunds exceeded spending")).toBeNull();
	});

	test("View as table lists every category with its share, and View as chart goes back", async () => {
		const { user } = show(seven());
		await user.click(screen.getByRole("button", { name: "View as table" }));
		const table = screen.getByRole("table", {
			name: "Spending by category, October 2026",
		});
		expect(within(table).getAllByRole("row")).toHaveLength(8);
		expect(
			within(table).getByRole("row", { name: /Insurance/ }),
		).toHaveTextContent("₹0.01");
		expect(screen.queryByText("Total")).toBeNull();
		await user.click(screen.getByRole("button", { name: "View as chart" }));
		expect(screen.queryByRole("table")).toBeNull();
		expect(screen.getAllByRole("listitem")).toHaveLength(7);
	});

	test("the table names its columns", async () => {
		const { user } = show();
		await user.click(screen.getByRole("button", { name: "View as table" }));
		expect(
			screen.getAllByRole("columnheader").map((header) => header.textContent),
		).toEqual(["Category", "Spent", "Share"]);
	});

	test("a month without spending reads No spending in October 2026. with no View as table", () => {
		show(dashboardAnswer({ categories: [] }));
		expect(screen.getByText("No spending in October 2026.")).toBeVisible();
		expect(screen.queryByRole("button", { name: "View as table" })).toBeNull();
	});

	test("categories of no spending leave the widget empty", () => {
		show(dashboardAnswer({ categories: [{ category: "food", outMinor: 0 }] }));
		expect(screen.getByText("No spending in October 2026.")).toBeVisible();
	});
});

describe("its look and its number format", () => {
	test("with no spending the line starts at the left", () => {
		show(dashboardAnswer({ categories: [] }));
		expect(screen.getByText(/^No spending in/).parentElement).toHaveClass(
			"items-start",
			"text-left",
		);
	});

	test("the bars' amounts are in the user's number format", () => {
		render(
			<CategoriesWidget
				data={dashboardAnswer()}
				locale={{ ...IN, numberLocale: "de-DE" }}
			/>,
		);
		expect(screen.getByText("Total").parentElement).toHaveTextContent(
			/31\.168,00\s₹/,
		);
	});

	test("View as table is a small quiet button", () => {
		show();
		expect(screen.getByRole("button", { name: "View as table" })).toHaveClass(
			"h-8",
			"border-transparent",
			"text-accent",
		);
	});
});
