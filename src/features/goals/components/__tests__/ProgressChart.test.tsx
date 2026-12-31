import { screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { moved } from "../../lib/__tests__/transactions";
import { ProgressChart, type ProgressChartProps } from "../ProgressChart";
import { draw } from "./draw";

const ROWS = [moved(1, "2026-10-01", 500000)];

function show(props: Partial<ProgressChartProps> = {}) {
	const onRetry = vi.fn();
	const view = draw(
		<ProgressChart
			goal={goalItem("vacation")}
			rows={ROWS}
			failed={false}
			onRetry={onRetry}
			formats={GOLDEN_FORMATS}
			{...props}
		/>,
	);
	const part = (name: string) =>
		view.container.querySelector<SVGElement>(`[data-part="${name}"]`)!;
	return { ...view, onRetry, part };
}
const look = (each: SVGElement, ...names: string[]) =>
	names.map((name) => each.getAttribute(name));

describe("how the chart is drawn (BR-F06-38)", () => {
	test("what it takes is dashed, and the pace is round dots in the Goal's color", () => {
		const { part } = show();
		const line = ["stroke-width", "stroke-dasharray", "stroke-linecap"];
		expect(look(part("takes"), ...line)).toEqual(["1.5", "6 4", null]);
		expect(part("takes")).toHaveClass("stroke-ink-2");
		expect(look(part("pace"), ...line)).toEqual(["2.5", "0.1 6", "round"]);
		expect(part("pace").style.stroke).toBe("var(--goal-teal)");
	});

	test("the solid line keeps its width while its box is stretched", () => {
		const { part } = show();
		expect(
			look(
				part("saved"),
				"fill",
				"stroke-width",
				"stroke-linejoin",
				"vector-effect",
			),
		).toEqual(["none", "2.5", "round", "non-scaling-stroke"]);
		const box = part("saved").parentElement!;
		expect(box).toHaveAttribute("viewBox", "0 0 1000 1000");
		expect(box).toHaveAttribute("preserveAspectRatio", "none");
	});

	test("today is a full point, and the target an open one", () => {
		const { part } = show();
		expect(look(part("now"), "cx", "cy", "r")).toEqual([
			"29.38%",
			"84.85%",
			"4.5",
		]);
		expect(part("now").style.fill).toBe("var(--goal-teal)");
		expect(look(part("target"), "cx", "cy", "r", "stroke-width")).toEqual([
			"100%",
			"9.09%",
			"4",
			"1.5",
		]);
		expect(part("target")).toHaveClass("fill-page");
	});

	test("its names under the plot are for the eye: the picture has its own", () => {
		show();
		const today = screen.getByText("Today");
		expect(today.style.left).toBe("29.38%");
		expect(today.closest("[aria-hidden=true]")).toHaveTextContent(
			"Sept 2026Today31 Mar 2027",
		);
	});

	test("the plot and the line of names have their heights", () => {
		show();
		expect(screen.getByRole("img")).toHaveClass("h-33", "w-full");
		expect(screen.getByText("Today").parentElement).toHaveClass(
			"relative",
			"h-3.5",
			"text-axis",
		);
	});

	test.each([
		// 62 of 248 days, and 731 of 1,075.
		["a quarter", "2026-09-10", "2027-05-07", "25%"],
		["68%", "2024-11-10", "2027-10-12", "68%"],
	])("at exactly %s along, today is still named", (_name, from, to, left) => {
		show({
			goal: goalItem("vacation", {
				record: { createdAt: `${from}T06:00:00.000Z`, targetDate: to },
			}),
		});
		expect(screen.getByText("Today").style.left).toBe(left);
	});

	test("the samples of the key are hidden, and in the lines' colors", () => {
		show();
		const samples = screen
			.getAllByRole("listitem")
			.map((line) => line.querySelector<HTMLElement>("[aria-hidden=true]")!);
		expect(samples.map((sample) => sample.style.borderTop)).toEqual([
			"2.5px solid var(--goal-teal)",
			"1.5px dashed var(--ink-2)",
			"3px dotted var(--goal-teal)",
		]);
	});
});

describe("what stands in its place", () => {
	test("a failure, with Retry, and no key and no table", async () => {
		const { user, onRetry } = show({ rows: undefined, failed: true });
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Progress could not be loaded.",
		);
		expect(screen.queryByRole("listitem")).toBeNull();
		expect(screen.queryByRole("button", { name: /View as/ })).toBeNull();
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	test("while it loads: a busy status, the key, and no table to view", () => {
		show({ rows: undefined });
		expect(
			screen.getByRole("status", { name: "Loading progress" }),
		).toHaveAttribute("aria-busy", "true");
		expect(screen.getAllByRole("listitem")).toHaveLength(3);
		expect(screen.queryByRole("button")).toBeNull();
	});

	test("rows that came empty say so, whatever the Goal counted", () => {
		show({ rows: [] });
		expect(screen.getByText(/^Nothing added yet\./)).toBeVisible();
		expect(screen.queryByRole("img")).toBeNull();
		expect(screen.queryByRole("button")).toBeNull();
	});

	test("the table's button is a quiet, small one, and the chart's section has its title", async () => {
		const { user } = show();
		const button = screen.getByRole("button", { name: "View as table" });
		expect(button).toHaveClass("h-8", "text-accent", "border-transparent");
		expect(
			screen.getByRole("region", { name: "On the way to 31 Mar 2027" }),
		).toBeVisible();
		await user.click(button);
		expect(
			screen.getByRole("table", { name: "Progress by month" }),
		).toBeVisible();
	});
});
