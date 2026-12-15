import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { WidgetFrame } from "../WidgetFrame";

describe("WidgetFrame (BR-F08-33, D-644)", () => {
	test("is a section named by its title, with its body", () => {
		render(
			<WidgetFrame title="Budgets">
				<p>Body</p>
			</WidgetFrame>,
		);
		const section = screen.getByRole("region", { name: "Budgets" });
		expect(
			within(section).getByRole("heading", { name: "Budgets" }),
		).toBeVisible();
		expect(within(section).getByText("Body")).toBeVisible();
	});

	test("shows its action and badge in the heading row", () => {
		render(
			<WidgetFrame
				title="Investments"
				action={<a href="/x">View all</a>}
				badge={<span>Simulated</span>}
			>
				<p>Body</p>
			</WidgetFrame>,
		);
		expect(screen.getByRole("link", { name: "View all" })).toBeVisible();
		expect(screen.getByText("Simulated")).toBeVisible();
	});

	test("fills the box it is given and keeps its content inside it", () => {
		render(
			<WidgetFrame
				title="Budgets"
				className="probe"
			>
				<p>Body</p>
			</WidgetFrame>,
		);
		const section = screen.getByRole("region", { name: "Budgets" });
		expect(section).toHaveClass(
			"h-full",
			"overflow-hidden",
			"flex-col",
			"probe",
		);
	});

	test("a body taller than the box scrolls inside it, so nothing is cut off (D-655)", () => {
		render(
			<WidgetFrame title="Budgets">
				<p>Body</p>
			</WidgetFrame>,
		);
		const body = screen.getByText("Body").parentElement!;
		expect(body).toHaveClass("overflow-y-auto", "min-h-0", "flex-1");
	});
});
