import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient, testNetwork } from "@/hooks/__tests__/helpers";
import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { MonthSummary } from "../MonthSummary";
import { IN } from "./helpers";

testNetwork();

function renderSummary(data = dashboardAnswer()) {
	return render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<MonthSummary
				data={data}
				locale={IN}
			/>
		</AppProviders>,
	);
}

describe("MonthSummary (BR-F08-07, BR-F08-08, D-632)", () => {
	test("is one section holding both halves", () => {
		const { container } = renderSummary();
		expect(container.querySelectorAll("section")).toHaveLength(1);
		expect(screen.getByText("Spent in October 2026")).toBeVisible();
		expect(screen.getByText("Where net savings went")).toBeVisible();
	});

	test("the spending half comes first, the savings half second", () => {
		renderSummary();
		const spent = screen.getByText("Spent in October 2026");
		const income = screen.getByText("Income");
		expect(
			spent.compareDocumentPosition(income) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	test("sits side by side from 28.75rem a column and stacks below it", () => {
		const { container } = renderSummary();
		expect(container.firstElementChild).toHaveClass(
			"grid-cols-[repeat(auto-fit,minmax(min(100%,28.75rem),1fr))]",
		);
	});

	test("stacks above what follows, so the day popover floats over the widgets (D-648)", () => {
		const { container } = renderSummary();
		expect(container.firstElementChild).toHaveClass("relative", "z-10");
	});

	test("shows a current month and a past one alike", () => {
		renderSummary(novemberAnswer());
		expect(screen.getByText("Spent in November 2026 · to date")).toBeVisible();
	});

	test("has no heading of its own: the page's h1 is the only one", () => {
		renderSummary();
		expect(screen.queryAllByRole("heading")).toHaveLength(0);
	});
});
