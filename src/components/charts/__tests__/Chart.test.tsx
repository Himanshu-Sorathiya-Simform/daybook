import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("../ChartCanvas", () => ({
	default: ({
		option,
		label,
		onSelect,
	}: {
		option: unknown;
		label: string;
		onSelect?: (mark: { seriesIndex: number; dataIndex: number }) => void;
	}) => (
		<button
			type="button"
			data-testid="canvas"
			data-label={label}
			data-option={JSON.stringify(option)}
			data-selectable={onSelect ? "yes" : "no"}
			onClick={() => onSelect?.({ seriesIndex: 1, dataIndex: 4 })}
		/>
	),
}));

const OPTION = { series: [{ type: "line", data: [1, 2] }] };

// `next/dynamic` keeps a chunk once it has loaded, so each test that watches the wait for it
// starts from a fresh copy of the module.
async function freshChart() {
	vi.resetModules();
	return (await import("../Chart")).Chart;
}

describe("Chart (BR-F09-14, BR-F09-21)", () => {
	test("reserves its height at once, before the chart's code arrives", async () => {
		const Chart = await freshChart();
		const { container } = render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
			/>,
		);
		expect(container.firstElementChild).toHaveStyle({ height: "128px" });
		await screen.findByTestId("canvas");
	});

	test("holds the place with a hidden skeleton that fills the box, until the canvas comes", async () => {
		const Chart = await freshChart();
		const { container } = render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
			/>,
		);
		const skeleton = container.querySelector("[aria-hidden='true']");
		expect(skeleton).toHaveClass("h-full");
		expect(screen.queryByTestId("canvas")).toBeNull();
		expect(await screen.findByTestId("canvas")).toBeInTheDocument();
		expect(container.querySelector("[aria-hidden='true']")).toBeNull();
	});

	test("hands the canvas its option and its label", async () => {
		const Chart = await freshChart();
		render(
			<Chart
				option={OPTION}
				label="Running total: ₹1.00 by day 2"
				height={128}
			/>,
		);
		const canvas = await screen.findByTestId("canvas");
		expect(canvas).toHaveAttribute(
			"data-label",
			"Running total: ₹1.00 by day 2",
		);
		expect(canvas).toHaveAttribute("data-option", JSON.stringify(OPTION));
	});

	test("the canvas sits inside the reserved box", async () => {
		const Chart = await freshChart();
		const { container } = render(
			<Chart
				option={OPTION}
				label="x"
				height={200}
			/>,
		);
		const canvas = await screen.findByTestId("canvas");
		expect(container.firstElementChild).toContainElement(canvas);
		expect(container.firstElementChild).toHaveStyle({ height: "200px" });
	});

	test("takes a className on its box", async () => {
		const Chart = await freshChart();
		const { container } = render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
				className="probe"
			/>,
		);
		expect(container.firstElementChild).toHaveClass("probe");
		await screen.findByTestId("canvas");
	});

	test("a second chart on the page finds the chunk already loaded", async () => {
		const Chart = await freshChart();
		const first = render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
			/>,
		);
		await screen.findByTestId("canvas");
		first.unmount();
		render(
			<Chart
				option={OPTION}
				label="y"
				height={128}
			/>,
		);
		expect(screen.getByTestId("canvas")).toHaveAttribute("data-label", "y");
	});

	test("hands the canvas the handler for a pressed mark (D-654)", async () => {
		const Chart = await freshChart();
		const onSelect = vi.fn();
		render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
				onSelect={onSelect}
			/>,
		);
		const canvas = await screen.findByTestId("canvas");
		expect(canvas).toHaveAttribute("data-selectable", "yes");
		canvas.click();
		expect(onSelect).toHaveBeenCalledWith({ seriesIndex: 1, dataIndex: 4 });
	});

	test("hands it none when there is none", async () => {
		const Chart = await freshChart();
		render(
			<Chart
				option={OPTION}
				label="x"
				height={128}
			/>,
		);
		expect(await screen.findByTestId("canvas")).toHaveAttribute(
			"data-selectable",
			"no",
		);
	});
});
