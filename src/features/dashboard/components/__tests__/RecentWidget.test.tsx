import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { dashboardAnswer, goldenRecent } from "../../lib/__tests__/fixtures";
import { RecentWidget } from "../RecentWidget";
import { IN } from "./helpers";

const october = () => dashboardAnswer({ recent: goldenRecent() });
const show = (data = october()) =>
	render(
		<RecentWidget
			data={data}
			locale={IN}
		/>,
	);

describe("Recent Transactions (BR-F08-16, AC-F08-32)", () => {
	test("is a section titled Recent Transactions", () => {
		show();
		expect(
			screen.getByRole("region", { name: "Recent Transactions" }),
		).toBeVisible();
	});

	test("lists golden October's 8 rows, newest first, each its own day's group", () => {
		show();
		expect(screen.getAllByRole("listitem")).toHaveLength(8);
		expect(screen.getAllByRole("list")).toHaveLength(8);
	});

	test("shows F03's day label and totals above each group", () => {
		show();
		expect(screen.getByText("Sat, 31 Oct")).toBeVisible();
		expect(screen.getByText("Out ₹380.00")).toBeVisible();
		expect(screen.getByText("To Goals ₹3,000.00")).toBeVisible();
		expect(screen.getByText("From Goals +₹1,000.00")).toBeVisible();
		expect(screen.getByText("Out −₹1,500.00")).toBeVisible();
	});

	test("each row is a link named like a list row, to the Transactions page with it selected", () => {
		show();
		const link = screen.getByRole("link", {
			name: "Swiggy, Food, 11:50 pm, −₹380.00",
		});
		const id = goldenRecent().items[0]!.id;
		expect(link).toHaveAttribute("href", `/transactions?txn=${id}`);
	});

	test("a Goal row reads as one", () => {
		show();
		expect(screen.getByText("From Vacation")).toBeVisible();
		expect(
			screen.getByRole("link", { name: "To Vacation, 9:30 am, −₹3,000.00" }),
		).toBeVisible();
	});

	test("a charge row says Auto", () => {
		show();
		expect(
			screen.getByRole("link", {
				name: /Amazon Prime, Entertainment, Auto, −₹1,499.00/,
			}),
		).toBeVisible();
	});

	test("rows are the compact row, so more of them fit (D-655)", () => {
		show();
		const row = screen.getAllByRole("link")[1]!.firstElementChild!;
		expect(row).toHaveClass("h-11.5");
		expect(row).not.toHaveClass("h-13.5");
	});

	test("View all opens October's Transactions", () => {
		show();
		expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31",
		);
	});

	test("a month without Transactions says so, in the month's words", () => {
		show(dashboardAnswer());
		expect(screen.getByText("No Transactions in October 2026.")).toBeVisible();
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);
	});

	test("View all stays on an empty month", () => {
		show(dashboardAnswer());
		expect(screen.getByRole("link", { name: "View all" })).toBeVisible();
	});

	test("the row links take no underline on hover and keep the ink, and View all keeps its underline as it is", () => {
		show();
		const row = screen.getAllByRole("link")[1]!;
		expect(row).toHaveClass("no-underline", "hover:no-underline", "text-ink");
		const viewAll = screen.getByRole("link", { name: "View all" });
		expect(viewAll).toHaveClass(
			"underline",
			"hover:decoration-1",
			"hover:text-accent-hover",
		);
	});

	test("names the month in the profile's words", () => {
		show(dashboardAnswer());
		expect(
			within(screen.getByRole("region")).getByText(/October 2026/),
		).toBeVisible();
	});
});

test("with no Transactions the line starts at the left", () => {
	show(dashboardAnswer({ recent: { ...goldenRecent(), items: [], groups: [] } }));
	expect(screen.getByText(/^No Transactions in/).parentElement).toHaveClass(
		"items-start",
		"text-left",
	);
});
