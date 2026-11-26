import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const fake = vi.hoisted(() => {
	type Chart = {
		box: HTMLElement;
		theme: string;
		opts: unknown;
		setOption: ReturnType<typeof vi.fn>;
		setTheme: ReturnType<typeof vi.fn>;
		resize: ReturnType<typeof vi.fn>;
		dispose: ReturnType<typeof vi.fn>;
		on: ReturnType<typeof vi.fn>;
	};
	return {
		charts: [] as Chart[],
		theme: { value: "light" as string | undefined },
		init: vi.fn(),
	};
});

vi.mock("../echarts", () => ({
	init: (box: HTMLElement, theme: string, opts: unknown) => {
		fake.init(box, theme, opts);
		const chart = {
			box,
			theme,
			opts,
			setOption: vi.fn(),
			setTheme: vi.fn(),
			resize: vi.fn(),
			dispose: vi.fn(),
			on: vi.fn(),
		};
		fake.charts.push(chart);
		return chart;
	},
}));
vi.mock("next-themes", () => ({
	useTheme: () => ({ resolvedTheme: fake.theme.value }),
}));

import ChartCanvas from "../ChartCanvas";

const OPTION = { series: [{ type: "line", data: [1, 2, 3] }] };
const OTHER = { series: [{ type: "line", data: [4, 5, 6] }] };

type Observer = {
	callback: () => void;
	observe: ReturnType<typeof vi.fn>;
	disconnect: ReturnType<typeof vi.fn>;
};
let observers: Observer[] = [];

function stubObserver() {
	observers = [];
	vi.stubGlobal(
		"ResizeObserver",
		class {
			callback: () => void;
			observe = vi.fn();
			disconnect = vi.fn();
			constructor(callback: () => void) {
				this.callback = callback;
				observers.push(this as unknown as Observer);
			}
		},
	);
}

function stubMotion(reduce: boolean) {
	window.matchMedia = vi.fn((query: string) => ({
		matches: reduce && query === "(prefers-reduced-motion: reduce)",
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
	fake.charts.length = 0;
	fake.init.mockClear();
	fake.theme.value = "light";
	stubObserver();
	stubMotion(false);
});
afterEach(() => {
	vi.unstubAllGlobals();
	// @ts-expect-error jsdom has none; some tests set one.
	delete window.matchMedia;
});

const chart = () => fake.charts.at(-1) as (typeof fake.charts)[number];
const lastOption = () =>
	chart().setOption.mock.calls.at(-1) as [Record<string, unknown>, unknown];

describe("the box (BR-F09-20)", () => {
	test("is one image, labelled with the chart's text, filling its parent", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="Running total: ₹31,168.00 by day 31"
			/>,
		);
		const box = screen.getByRole("img", {
			name: "Running total: ₹31,168.00 by day 31",
		});
		expect(box).toHaveClass("size-full");
	});

	test("the label follows the prop", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="first"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OPTION}
				label="second"
			/>,
		);
		expect(screen.getByRole("img")).toHaveAttribute("aria-label", "second");
	});
});

describe("the instance (BR-F09-14)", () => {
	test("is created once on the box, on the canvas renderer, in the light theme", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(fake.init).toHaveBeenCalledTimes(1);
		expect(chart().box).toBe(screen.getByRole("img"));
		expect(chart().theme).toBe("daybook-light");
		expect(chart().opts).toEqual({ renderer: "canvas" });
	});

	test("starts in the dark theme when the page is dark", () => {
		fake.theme.value = "dark";
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().theme).toBe("daybook-dark");
	});

	test("starts light until the page knows its theme", () => {
		fake.theme.value = undefined;
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().theme).toBe("daybook-light");
	});

	test("is disposed when the box unmounts, once", () => {
		const { unmount } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		const instance = chart();
		unmount();
		expect(instance.dispose).toHaveBeenCalledTimes(1);
	});

	test("survives React's double mount in development: the first is disposed, the second draws", () => {
		render(
			<StrictMode>
				<ChartCanvas
					option={OPTION}
					label="x"
				/>
			</StrictMode>,
		);
		expect(fake.charts).toHaveLength(2);
		expect(fake.charts[0]?.dispose).toHaveBeenCalledTimes(1);
		expect(fake.charts[1]?.dispose).not.toHaveBeenCalled();
		expect(fake.charts[1]?.setOption).toHaveBeenCalled();
	});

	test("is created before the option is set", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(fake.init.mock.invocationCallOrder[0]).toBeLessThan(
			chart().setOption.mock.invocationCallOrder[0] as number,
		);
	});
});

describe("the option (BR-F09-18, BR-F09-20)", () => {
	test("is set with the label as ECharts' own aria description, and animation on", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="Running total"
			/>,
		);
		const [option, options] = lastOption();
		expect(option).toEqual({
			aria: { enabled: true, label: { description: "Running total" } },
			...OPTION,
			animation: true,
		});
		expect(options).toEqual({ notMerge: true });
	});

	test("a new option replaces the old one on the same instance", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OTHER}
				label="x"
			/>,
		);
		expect(fake.init).toHaveBeenCalledTimes(1);
		expect(chart().setOption).toHaveBeenCalledTimes(2);
		expect(lastOption()[0]).toMatchObject(OTHER);
		expect(lastOption()[1]).toEqual({ notMerge: true });
	});

	test("a new label is set as the description too", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="first"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OPTION}
				label="second"
			/>,
		);
		expect(lastOption()[0]).toMatchObject({
			aria: { label: { description: "second" } },
		});
	});

	test("the same option and label draw nothing again", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().setOption).toHaveBeenCalledTimes(1);
	});

	test("a user who prefers reduced motion gets no animation", () => {
		stubMotion(true);
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(lastOption()[0]).toMatchObject({ animation: false });
	});

	test("an option's own animation setting never beats the preference", () => {
		stubMotion(true);
		render(
			<ChartCanvas
				option={{ ...OPTION, animation: true }}
				label="x"
			/>,
		);
		expect(lastOption()[0]).toMatchObject({ animation: false });
	});
});

describe("the theme (BR-F09-15)", () => {
	test("a change of theme switches the live instance, without recreating it", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		const instance = chart();
		fake.theme.value = "dark";
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(instance.setTheme).toHaveBeenCalledExactlyOnceWith("daybook-dark");
		expect(fake.init).toHaveBeenCalledTimes(1);
		expect(instance.dispose).not.toHaveBeenCalled();
	});

	test("the first render sets no theme: the instance was made with it", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().setTheme).not.toHaveBeenCalled();
	});

	test("a theme change alone redraws no option", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		fake.theme.value = "dark";
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().setOption).toHaveBeenCalledTimes(1);
	});

	test("light, dark, light again: each switch once", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		fake.theme.value = "dark";
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		fake.theme.value = "light";
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().setTheme.mock.calls).toEqual([
			["daybook-dark"],
			["daybook-light"],
		]);
	});

	test("a rerender in the same theme switches nothing", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OTHER}
				label="y"
			/>,
		);
		expect(chart().setTheme).not.toHaveBeenCalled();
	});

	test("an unknown theme is light", () => {
		fake.theme.value = "system";
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().theme).toBe("daybook-light");
	});
});

describe("resizing (BR-F09-14)", () => {
	test("watches its box and resizes the chart when it changes", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(observers).toHaveLength(1);
		expect(observers[0]?.observe).toHaveBeenCalledWith(screen.getByRole("img"));
		act(() => observers[0]?.callback());
		expect(chart().resize).toHaveBeenCalledTimes(1);
	});

	test("stops watching when it unmounts", () => {
		const { unmount } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		unmount();
		expect(observers[0]?.disconnect).toHaveBeenCalledTimes(1);
	});

	test("works in a browser with no ResizeObserver", () => {
		vi.stubGlobal("ResizeObserver", undefined);
		const { unmount } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(chart().setOption).toHaveBeenCalled();
		expect(() => unmount()).not.toThrow();
	});

	test("one observer for the life of the chart, however often it redraws", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OTHER}
				label="y"
			/>,
		);
		rerender(
			<ChartCanvas
				option={OPTION}
				label="z"
			/>,
		);
		expect(observers).toHaveLength(1);
	});
});

describe("pressing a mark (D-654)", () => {
	/** What the chart's one click listener does with a mark ECharts reports. */
	const press = (mark: unknown) => {
		const [name, listener] = chart().on.mock.calls.at(-1) as [
			string,
			(mark: unknown) => void,
		];
		expect(name).toBe("click");
		act(() => listener(mark));
	};

	test("listens for clicks once, whatever the option does", () => {
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={() => {}}
			/>,
		);
		rerender(
			<ChartCanvas
				option={OTHER}
				label="x"
				onSelect={() => {}}
			/>,
		);
		expect(chart().on).toHaveBeenCalledTimes(1);
	});

	test("tells the handler which series and datum was pressed", () => {
		const onSelect = vi.fn();
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={onSelect}
			/>,
		);
		press({ seriesIndex: 1, dataIndex: 7, componentType: "series" });
		expect(onSelect).toHaveBeenCalledExactlyOnceWith({
			seriesIndex: 1,
			dataIndex: 7,
		});
	});

	test("the first series and the first datum are marks too", () => {
		const onSelect = vi.fn();
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={onSelect}
			/>,
		);
		press({ seriesIndex: 0, dataIndex: 0 });
		expect(onSelect).toHaveBeenCalledWith({ seriesIndex: 0, dataIndex: 0 });
	});

	test("ignores a click that is no datum, such as one on the axis", () => {
		const onSelect = vi.fn();
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={onSelect}
			/>,
		);
		press({ componentType: "xAxis" });
		press({ seriesIndex: 1 });
		press({ dataIndex: 1 });
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("calls the latest handler, not the one the chart was made with", () => {
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = render(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={first}
			/>,
		);
		rerender(
			<ChartCanvas
				option={OPTION}
				label="x"
				onSelect={second}
			/>,
		);
		press({ seriesIndex: 0, dataIndex: 3 });
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	test("a chart with no handler does nothing on a click", () => {
		render(
			<ChartCanvas
				option={OPTION}
				label="x"
			/>,
		);
		expect(() => press({ seriesIndex: 0, dataIndex: 0 })).not.toThrow();
	});
});
