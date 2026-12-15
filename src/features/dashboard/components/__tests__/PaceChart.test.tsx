import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { dashboardAnswer, novemberAnswer } from "../../lib/__tests__/fixtures";
import { PaceChart } from "../PaceChart";
import { IN } from "./helpers";

const chart = () => screen.getByTestId("chart");

describe("golden October (F08 section 5, AC-F08-28)", () => {
	test("draws the chart with F08's label, 128 px high", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		expect(chart()).toHaveAttribute(
			"aria-label",
			"Running total: ₹31,168.00 by day 31, against ₹28,049.00 in September.",
		);
		expect(chart()).toHaveAttribute("data-height", "128");
	});

	test("says the same in a sentence under the chart", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		expect(
			screen.getByText(
				"By day 31 you had spent ₹31,168.00, ₹3,119.00 more than by the same day in September.",
			),
		).toBeVisible();
	});

	test("names both months in a legend, the month first", () => {
		const { container } = render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		const legend = container.querySelector(".mt-1.flex");
		expect(legend).toHaveTextContent("October");
		expect(legend).toHaveTextContent("September");
		expect((legend?.textContent ?? "").indexOf("October")).toBeLessThan(
			(legend?.textContent ?? "").indexOf("September"),
		);
	});

	test("keys the lines like they are drawn: solid accent, dashed neutral, both hidden from screen readers", () => {
		const { container } = render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		const current = container.querySelector('[data-part="current-key"]');
		const previous = container.querySelector('[data-part="previous-key"]');
		expect(current).toHaveClass("bg-accent");
		expect(previous).toHaveClass("border-bar", "border-dashed");
		expect(current).toHaveAttribute("aria-hidden", "true");
		expect(previous).toHaveAttribute("aria-hidden", "true");
	});

	test("hands the chart the month's option: two lines named for the months", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		const option = JSON.parse(chart().getAttribute("data-option") ?? "{}") as {
			series: { name: string }[];
		};
		expect(option.series.map((series) => series.name)).toEqual([
			"October",
			"September",
		]);
	});
});

describe("golden November, to date", () => {
	test("is about today, day 2, against October by the same day", () => {
		render(
			<PaceChart
				data={novemberAnswer()}
				locale={IN}
			/>,
		);
		expect(
			screen.getByText(
				"By day 2 you had spent ₹18,420.00, ₹420.00 more than by the same day in October.",
			),
		).toBeVisible();
		expect(chart()).toHaveAttribute(
			"aria-label",
			"Running total: ₹18,420.00 by day 2, against ₹18,000.00 in October.",
		);
	});
});

describe("formats follow the profile (BR-F02-18)", () => {
	test("a German profile reads Oktober and 31.168,00", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={{ ...IN, numberLocale: "de-DE", dateLocale: "de-DE" }}
			/>,
		);
		expect(screen.getByText(/Oktober/)).toBeVisible();
		expect(screen.getByText(/31\.168,00/)).toBeVisible();
	});
});

describe("the text is the accessible version (BR-F09-20)", () => {
	test("the sentence is real text, not an image", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		expect(screen.getByText(/By day 31/).tagName).toBe("P");
	});

	test("the chart is the page's one image here", () => {
		render(
			<PaceChart
				data={dashboardAnswer()}
				locale={IN}
			/>,
		);
		expect(screen.getAllByRole("img")).toHaveLength(1);
	});
});
