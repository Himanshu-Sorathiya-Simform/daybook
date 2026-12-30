import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";

import { FigureTable } from "../FigureTable";

const ROWS = [
	{ key: "housing", head: "Housing", cells: ["₹18,000.00", "57.8%"] },
	{ key: "food", head: "Food", cells: ["₹6,220.00", "20.0%"] },
];

describe("FigureTable (D-117)", () => {
	test("is a table named by its caption", () => {
		render(
			<FigureTable
				caption="Spending by category, October 2026"
				columns={["Category", "Spent", "Share"]}
				rows={ROWS}
			/>,
		);
		expect(
			screen.getByRole("table", {
				name: "Spending by category, October 2026",
			}),
		).toBeInTheDocument();
	});

	test("has a column header for each column", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Category", "Spent", "Share"]}
				rows={ROWS}
			/>,
		);
		expect(
			screen.getAllByRole("columnheader").map((header) => header.textContent),
		).toEqual(["Category", "Spent", "Share"]);
	});

	test("names each row by its first cell, a row header", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Category", "Spent", "Share"]}
				rows={ROWS}
			/>,
		);
		expect(
			screen.getAllByRole("rowheader").map((header) => header.textContent),
		).toEqual(["Housing", "Food"]);
	});

	test("shows each row's figures in order", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Category", "Spent", "Share"]}
				rows={ROWS}
			/>,
		);
		const food = screen.getByRole("row", { name: /Food/ });
		expect(
			within(food)
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual(["₹6,220.00", "20.0%"]);
	});

	test("right-aligns the figures and left-aligns the names", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Category", "Spent"]}
				rows={[{ key: "a", head: "Food", cells: ["₹1.00"] }]}
			/>,
		);
		expect(screen.getByRole("columnheader", { name: "Category" })).toHaveClass(
			"text-left",
		);
		expect(screen.getByRole("columnheader", { name: "Spent" })).toHaveClass(
			"text-right",
		);
		expect(screen.getByRole("cell", { name: "₹1.00" })).toHaveClass(
			"text-right",
		);
	});

	test("with no rows it is only its header", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Month", "Income"]}
				rows={[]}
			/>,
		);
		expect(screen.getAllByRole("row")).toHaveLength(1);
	});

	test("takes the caller's classes", () => {
		render(
			<FigureTable
				caption="x"
				columns={["A"]}
				rows={[]}
				className="mt-4"
			/>,
		);
		expect(screen.getByRole("table")).toHaveClass("mt-4", "w-full");
	});

	test("is inside a region named by the caption that takes focus, so a box that scrolls it can be scrolled by key (WCAG 2.1.1)", async () => {
		render(
			<FigureTable
				caption="Spending by category, October 2026"
				columns={["Category", "Spent"]}
				rows={[{ key: "food", head: "Food", cells: ["₹6,220.00"] }]}
			/>,
		);
		const region = screen.getByRole("region", {
			name: "Spending by category, October 2026",
		});
		expect(region).toHaveAttribute("tabindex", "0");
		expect(within(region).getByRole("table")).toBeInTheDocument();
		await userEvent.tab();
		expect(region).toHaveFocus();
	});

	test("each heading says it heads its column", () => {
		render(
			<FigureTable
				caption="x"
				columns={["Month", "Income"]}
				rows={[]}
			/>,
		);
		for (const heading of screen.getAllByRole("columnheader"))
			expect(heading).toHaveAttribute("scope", "col");
	});
});
