import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { AppProviders } from "@/components/app/AppProviders";
import { testClient, testNetwork } from "@/hooks/__tests__/helpers";
import type { StripView } from "../../lib/summary";
import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { MonthSummary } from "../MonthSummary";
import { SUMMARY_FRAME } from "../summaryLayout";
import { IN } from "./helpers";

testNetwork();

function renderSummary(
	data = dashboardAnswer(),
	stripView: StripView = "daily",
	onStripViewChange: (view: StripView) => void = () => {},
) {
	return render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<MonthSummary
				data={data}
				locale={IN}
				stripView={stripView}
				onStripViewChange={onStripViewChange}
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

	test("sits side by side from 28.75rem a column and stacks below it, on the shared frame", () => {
		const { container } = renderSummary();
		expect(container.firstElementChild?.className).toContain(SUMMARY_FRAME);
		expect(SUMMARY_FRAME).toContain(
			"grid-cols-[repeat(auto-fit,minmax(min(100%,28.75rem),1fr))]",
		);
	});

	test("keeps the design's spacing: 48px between the halves, 28px when stacked, 24 by 22 of padding", () => {
		const classes = SUMMARY_FRAME.split(" ");
		expect(classes).toEqual(
			expect.arrayContaining([
				"gap-x-12",
				"gap-y-7",
				"px-6",
				"py-5.5",
				"max-md:p-4.5",
			]),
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

describe("the view it is given (BR-F08-29, D-651)", () => {
	test("Daily shows the strip", () => {
		renderSummary(dashboardAnswer(), "daily");
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
		expect(screen.getByRole("radio", { name: "Daily" })).toBeChecked();
	});

	test("Pace shows the chart, not the strip", () => {
		renderSummary(dashboardAnswer(), "pace");
		expect(screen.getByTestId("chart")).toBeInTheDocument();
		expect(screen.queryByRole("group", { name: "Daily spending" })).toBeNull();
		expect(screen.getByRole("radio", { name: "Pace" })).toBeChecked();
	});

	test("choosing the other view reports it, once, and leaves the choice to the page", async () => {
		const onChange = vi.fn();
		renderSummary(dashboardAnswer(), "daily", onChange);
		await userEvent.setup().click(screen.getByRole("radio", { name: "Pace" }));
		expect(onChange).toHaveBeenCalledExactlyOnceWith("pace");
		// The page has not changed it, so the summary still shows Daily.
		expect(screen.getByRole("radio", { name: "Daily" })).toBeChecked();
	});

	test("choosing Daily from Pace reports daily", async () => {
		const onChange = vi.fn();
		renderSummary(dashboardAnswer(), "pace", onChange);
		await userEvent.setup().click(screen.getByRole("radio", { name: "Daily" }));
		expect(onChange).toHaveBeenCalledExactlyOnceWith("daily");
	});
});
